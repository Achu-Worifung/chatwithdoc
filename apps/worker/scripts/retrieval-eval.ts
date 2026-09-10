/**
 * Retrieval evaluation harness.
 *
 * Ingests the fixture docs in scripts/fixtures/ through the REAL
 * chunk -> embed -> persist path, then runs scripts/fixtures/questions.json
 * against the same pgvector retrieval query apps/api uses
 * (chat.service.ts#retrieveRelevantChunks) and reports Recall@5, Recall@10,
 * MRR (over positive questions) plus a negative-question pass rate.
 *
 * Every retrieval change in the plan (Phase 1B: chunking, heading prefixes,
 * hybrid + RRF, query rewriting) re-runs this and appends a row to
 * scripts/retrieval-eval.results.md. A change ships only if the numbers hold
 * or improve.
 *
 *   pnpm --filter @chatwithdoc/worker retrieval-eval -- --label baseline
 *   pnpm --filter @chatwithdoc/worker retrieval-eval -- --label "chunk 800/120" --chunk-size 800 --chunk-overlap 120
 *   pnpm --filter @chatwithdoc/worker retrieval-eval -- --label "retrieval only" --no-ingest
 *
 * Needs local Postgres (docker-compose) and OPENAI_API_KEY. Uses a synthetic
 * user id so it never touches real data.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import OpenAI from 'openai';
import { prisma } from '@chatwithdoc/db';
import { chunkDocument } from '../src/ingestion/chunk-text';
import { embedChunks } from '../src/ingestion/embed-chunks';
import { persistChunks, type ChunkToPersist } from '../src/ingestion/persist-chunks';

const EVAL_USER_ID = 'retrieval-eval-user';
const EMBEDDING_MODEL = 'text-embedding-3-small';
const CHAT_MODEL = 'gpt-4o-mini';
const FIXTURES_DIR = join(__dirname, 'fixtures');
const RESULTS_FILE = join(__dirname, 'retrieval-eval.results.md');

// A negative question passes when even the closest chunk is at least this far
// away (cosine distance) — i.e. the system is not confidently surfacing
// unrelated content. Tuned to sit above the observed "genuinely relevant"
// band (~0.3-0.7) and below the "clearly unrelated" band (~0.8+).
const NEGATIVE_FLOOR = 0.75;

const FIXTURES: Record<string, { file: string; docId: string; filename: string }> = {
  transformer: {
    file: 'transformer-architecture.md',
    docId: '00000000-0000-4000-8000-000000000t01',
    filename: 'transformer-architecture.md',
  },
  raft: {
    file: 'raft-consensus.md',
    docId: '00000000-0000-4000-8000-0000000000r01',
    filename: 'raft-consensus.md',
  },
};

interface EvalQuestion {
  id: string;
  kind: string;
  scope: 'transformer' | 'raft' | 'both';
  question: string;
  mustContainAny: string[];
  history?: Array<['user' | 'assistant', string]>;
}

const CANDIDATE_POOL = 30;
const RRF_K = 60;

interface Args {
  label: string;
  chunkSize?: number;
  chunkOverlap?: number;
  headingPrefix: boolean;
  vectorOnly: boolean;
  condense: boolean;
  topK: number;
  ingest: boolean;
}

function parseArgs(): Args {
  const argv = process.argv.slice(2);
  const val = (flag: string): string | undefined => {
    const i = argv.indexOf(flag);
    return i === -1 ? undefined : argv[i + 1];
  };
  return {
    label: val('--label') ?? 'unlabelled',
    chunkSize: val('--chunk-size') ? Number(val('--chunk-size')) : undefined,
    chunkOverlap: val('--chunk-overlap') ? Number(val('--chunk-overlap')) : undefined,
    headingPrefix: !argv.includes('--no-headings'),
    vectorOnly: argv.includes('--vector-only'),
    condense: !argv.includes('--no-condense'),
    topK: val('--top-k') ? Number(val('--top-k')) : 8,
    ingest: !argv.includes('--no-ingest'),
  };
}

function openai(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY not set (pass it in the env or via ../../.env)');
  }
  return new OpenAI({ apiKey });
}

async function ingestFixtures(args: Args): Promise<void> {
  await prisma.user.upsert({
    where: { id: EVAL_USER_ID },
    create: { id: EVAL_USER_ID, clerkUserId: `clerk-${EVAL_USER_ID}`, email: 'retrieval-eval@example.com' },
    update: {},
  });

  for (const [key, fx] of Object.entries(FIXTURES)) {
    const fullText = readFileSync(join(FIXTURES_DIR, fx.file), 'utf-8');
    await prisma.document.upsert({
      where: { id: fx.docId },
      create: {
        id: fx.docId,
        userId: EVAL_USER_ID,
        filename: fx.filename,
        mimeType: 'text/markdown',
        sizeBytes: Buffer.byteLength(fullText),
        blobKey: `${EVAL_USER_ID}/${fx.docId}/original.md`,
        status: 'ready',
      },
      update: { status: 'ready' },
    });

    const chunks = chunkDocument(fullText, {
      chunkSize: args.chunkSize,
      chunkOverlap: args.chunkOverlap,
      headingPrefix: args.headingPrefix,
    });
    const embeddings = await embedChunks(chunks.map((c) => c.text));
    const rows: ChunkToPersist[] = chunks.map((c, index) => ({
      documentId: fx.docId,
      userId: EVAL_USER_ID,
      chunkIndex: index,
      content: c.text,
      pageNumber: null,
      embedding: embeddings[index]!,
    }));
    await persistChunks(fx.docId, EVAL_USER_ID, rows);
    console.log(`  ingested ${key}: ${rows.length} chunks (size ${args.chunkSize ?? 'default'}/${args.chunkOverlap ?? 'default'}, headings ${args.headingPrefix})`);
  }
}

/** Mirrors chat.service.ts#condenseQuery — rewrite a follow-up into a
 * standalone search query, skipping self-contained questions. */
async function condenseQuery(
  client: OpenAI,
  history: EvalQuestion['history'],
  question: string,
): Promise<string> {
  const q = question.trim();
  if (!history || history.length === 0) return q;
  const referential =
    /^(it|its|it's|that|this|they|those|these|there|and|also|same|what about|how about|what of|and what|and how)\b/i;
  if (!referential.test(q) && q.split(/\s+/).length > 5) return q;

  const recent = history
    .slice(-4)
    .map(([r, c]) => `${r}: ${c}`)
    .join('\n');
  const res = await client.chat.completions.create({
    model: CHAT_MODEL,
    temperature: 0,
    max_tokens: 60,
    messages: [
      {
        role: 'system',
        content:
          "Rewrite the user's follow-up as one standalone search query that makes sense with no conversation context. Resolve pronouns and implicit references from the conversation. Output only the query.",
      },
      { role: 'user', content: `Conversation:\n${recent}\n\nFollow-up: ${q}\n\nStandalone query:` },
    ],
  });
  return res.choices[0]?.message?.content?.trim() || q;
}

function scopeDocIds(scope: EvalQuestion['scope']): string[] {
  if (scope === 'both') return [FIXTURES.transformer!.docId, FIXTURES.raft!.docId];
  return [FIXTURES[scope]!.docId];
}

interface RetrievedRow {
  id: string;
  content: string;
  distance: number;
}

/** Mirrors apps/api/src/chat/chat.service.ts#retrieveRelevantChunks (vector +
 * full-text candidates fused with RRF), so a retrieval-code change can be
 * measured here before it ships. `--vector-only` disables the lexical arm for
 * A/B comparison. */
async function retrieve(
  client: OpenAI,
  documentIds: string[],
  question: string,
  topK: number,
  vectorOnly: boolean,
): Promise<RetrievedRow[]> {
  const emb = await client.embeddings.create({ model: EMBEDDING_MODEL, input: question });
  const vec = `[${emb.data[0]!.embedding.join(',')}]`;
  const [, , vectorRows, lexicalRows] = await prisma.$transaction([
    prisma.$executeRaw`SELECT set_config('app.user_id', ${EVAL_USER_ID}, true)`,
    // Force exact (brute-force) scan — the production HNSW index is approximate
    // and its tie-region ordering jitters run to run, swamping the small deltas
    // this eval measures. The fixture corpus is tiny, so exact search is instant.
    prisma.$executeRaw`SET LOCAL enable_indexscan = off`,
    prisma.$queryRaw<RetrievedRow[]>`
      SELECT dc.id, dc.content, (dc.embedding <=> ${vec}::vector)::float8 AS distance
      FROM document_chunks dc
      WHERE dc.user_id = ${EVAL_USER_ID} AND dc.document_id = ANY(${documentIds})
      ORDER BY distance
      LIMIT ${CANDIDATE_POOL}
    `,
    prisma.$queryRaw<RetrievedRow[]>`
      SELECT dc.id, dc.content, (dc.embedding <=> ${vec}::vector)::float8 AS distance
      FROM document_chunks dc
      WHERE dc.user_id = ${EVAL_USER_ID} AND dc.document_id = ANY(${documentIds})
        AND dc.content_tsv @@ websearch_to_tsquery('english', ${question})
      ORDER BY ts_rank(dc.content_tsv, websearch_to_tsquery('english', ${question})) DESC
      LIMIT ${CANDIDATE_POOL}
    `,
  ]);

  const norm = (r: RetrievedRow): RetrievedRow => ({ ...r, distance: Number(r.distance) });
  if (vectorOnly) return vectorRows.map(norm).slice(0, topK);

  const score = new Map<string, number>();
  const byId = new Map<string, RetrievedRow>();
  for (const list of [vectorRows, lexicalRows]) {
    list.forEach((row, rank) => {
      score.set(row.id, (score.get(row.id) ?? 0) + 1 / (RRF_K + rank));
      if (!byId.has(row.id)) byId.set(row.id, norm(row));
    });
  }
  return [...byId.values()]
    .sort((a, b) => (score.get(b.id) ?? 0) - (score.get(a.id) ?? 0))
    .slice(0, topK);
}

const norm = (s: string): string => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** 0-based rank of the first chunk containing any expected substring, or -1.
 * Whitespace is collapsed on both sides so a predicate still matches across a
 * hard line-wrap in the fixture / chunk. */
function firstRelevantRank(rows: RetrievedRow[], mustContainAny: string[]): number {
  const needles = mustContainAny.map(norm);
  return rows.findIndex((r) => {
    const hay = norm(r.content);
    return needles.some((n) => hay.includes(n));
  });
}

async function main(): Promise<void> {
  const args = parseArgs();
  const client = openai();

  if (args.ingest) {
    console.log('[eval] ingesting fixtures...');
    await ingestFixtures(args);
  } else {
    console.log('[eval] --no-ingest: reusing existing chunks');
  }

  const { questions } = JSON.parse(readFileSync(join(FIXTURES_DIR, 'questions.json'), 'utf-8')) as {
    questions: EvalQuestion[];
  };

  const positives: Array<{ id: string; kind: string; rank: number }> = [];
  const negatives: Array<{ id: string; bestDist: number; pass: boolean }> = [];
  const perKind = new Map<string, { hit5: number; total: number }>();

  console.log('\n[eval] running', questions.length, 'questions (topK', args.topK, ')\n');
  console.log('  id'.padEnd(24), 'kind'.padEnd(20), 'rank', ' bestDist  result');

  for (const q of questions) {
    const searchQuery = args.condense
      ? await condenseQuery(client, q.history, q.question)
      : q.question;
    const rows = await retrieve(client, scopeDocIds(q.scope), searchQuery, args.topK, args.vectorOnly);
    const bestDist = rows[0]?.distance ?? 1;

    if (q.kind === 'negative') {
      const pass = bestDist > NEGATIVE_FLOOR;
      negatives.push({ id: q.id, bestDist, pass });
      console.log(`  ${q.id.padEnd(22)} ${q.kind.padEnd(20)}  -   ${bestDist.toFixed(3)}    ${pass ? 'ok (no confident match)' : 'FALSE POSITIVE'}`);
      continue;
    }

    const rank = firstRelevantRank(rows, q.mustContainAny);
    positives.push({ id: q.id, kind: q.kind, rank });
    const k = perKind.get(q.kind) ?? { hit5: 0, total: 0 };
    k.total += 1;
    if (rank >= 0 && rank < 5) k.hit5 += 1;
    perKind.set(q.kind, k);
    const shown = rank < 0 ? 'MISS' : `#${rank + 1}`;
    console.log(`  ${q.id.padEnd(22)} ${q.kind.padEnd(20)} ${shown.padEnd(4)} ${bestDist.toFixed(3)}    ${rank >= 0 && rank < 5 ? 'hit@5' : rank >= 0 ? 'hit@10+' : 'miss'}`);
  }

  const recallAt = (n: number): number =>
    positives.filter((p) => p.rank >= 0 && p.rank < n).length / positives.length;
  const mrr =
    positives.reduce((sum, p) => sum + (p.rank >= 0 ? 1 / (p.rank + 1) : 0), 0) / positives.length;
  const negPass = negatives.filter((n) => n.pass).length / Math.max(1, negatives.length);

  const r5 = recallAt(5);
  const r10 = recallAt(Math.min(10, args.topK));

  console.log('\n[eval] aggregate');
  console.log(`  positives:        ${positives.length}`);
  console.log(`  Recall@5:         ${r5.toFixed(3)}`);
  console.log(`  Recall@${Math.min(10, args.topK)}:${' '.repeat(Math.max(0, 9 - String(Math.min(10, args.topK)).length))}${r10.toFixed(3)}`);
  console.log(`  MRR:              ${mrr.toFixed(3)}`);
  console.log(`  negatives:        ${negatives.length}  pass rate ${negPass.toFixed(3)}`);
  console.log('\n  by kind (Recall@5):');
  for (const [kind, k] of [...perKind.entries()].sort()) {
    console.log(`    ${kind.padEnd(22)} ${(k.hit5 / k.total).toFixed(2)}  (${k.hit5}/${k.total})`);
  }

  const missed = positives.filter((p) => p.rank < 0 || p.rank >= 5).map((p) => p.id);
  if (missed.length) console.log('\n  not in top-5:', missed.join(', '));

  const knobs = `chunk ${args.chunkSize ?? 'def'}/${args.chunkOverlap ?? 'def'}, headings ${args.headingPrefix ? 'on' : 'off'}, ${args.vectorOnly ? 'vector-only' : 'hybrid+RRF'}, condense ${args.condense ? 'on' : 'off'}, topK ${args.topK}`;
  const row = `| ${new Date().toISOString().slice(0, 16).replace('T', ' ')} | ${args.label} | ${knobs} | ${r5.toFixed(3)} | ${r10.toFixed(3)} | ${mrr.toFixed(3)} | ${negPass.toFixed(3)} |`;
  let md = '';
  try {
    md = readFileSync(RESULTS_FILE, 'utf-8');
  } catch {
    md =
      '# Retrieval eval results\n\nAppend-only. Each row is one `retrieval-eval` run. Recall/MRR are over positive questions; NegPass is the negative-question pass rate.\n\n| when (UTC) | label | knobs | Recall@5 | Recall@10 | MRR | NegPass |\n| --- | --- | --- | --- | --- | --- | --- |\n';
  }
  const { writeFileSync } = await import('node:fs');
  writeFileSync(RESULTS_FILE, `${md.trimEnd()}\n${row}\n`);
  console.log(`\n[eval] appended to ${RESULTS_FILE}`);

  await prisma.$disconnect();
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
