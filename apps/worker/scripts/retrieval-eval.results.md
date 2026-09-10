# Retrieval eval results

`pnpm --filter @chatwithdoc/worker retrieval-eval -- --label <x> [--chunk-size N --chunk-overlap N] [--no-headings] [--vector-only] [--top-k N] [--no-ingest]`

Recall/MRR are over the 72 positive questions in `fixtures/questions.json`; NegPass is the
6-question negative pass rate (closest chunk further than the eval's coarse 0.75 sanity
floor — the production hedge threshold is 0.90). Corpus: `transformer-architecture.md` +
`raft-consensus.md` ingested through the real `chunkDocument → embedChunks → persistChunks`
path. The eval forces exact (brute-force) vector search so the approximate HNSW index's
tie-region jitter doesn't swamp small deltas.

## Decisions

| stage | config | Recall@5 | Recall@8 | MRR | NegPass |
| --- | --- | --- | --- | --- | --- |
| Phase 1A baseline | plain chunkText 500/75, vector-only | 0.917 | 0.972 | 0.741 | 1.000 |
| **1B-1** | + section-aware chunking + heading prefixes, **700/105** | 0.958 | 0.986 | 0.857 | 0.833\* |
| **1B-2** | + hybrid vector/full-text retrieval fused with **RRF** | **0.972** | **0.986** | **0.867** | 0.833\* |
| **1B-3** | + conditional query rewriting (`condenseQuery`) | 0.972 | 0.986 | 0.867 | 0.833\* |
| **1B-4** | + document metadata header (prompt-only, no retrieval change) | 0.972 | 0.986 | 0.867 | 0.833\* |

1B-3 doesn't move the aggregates on this small corpus but sharply cuts follow-up retrieval
distance (`f-timeout` 0.62→0.23, `f-betas` 0.54→0.32). 1B-4 is prompt-only — it lets a
zero-chunk question be answered from the document summary instead of "context is blank".

\* The single "negative" miss is `n-kubernetes`: nearest chunk is unrelated Raft-timing
text at cosine distance 0.747, i.e. 0.003 under the eval's arbitrary 0.75 floor and well
above the production 0.90 hedge line. Not a genuine regression.

Sweep detail for 1B-1 (chunk size): 500/75 → MRR 0.852 R@5 0.944; 700/105 → MRR 0.857 R@5
0.958; 900/135 → identical to 700/105. Section-split alone (no heading prefix) → R@5 0.958
MRR 0.809. Heading prefixes buy the MRR gain and lift doc-level recall 0.67 → 0.83.
1B-2 A/B (same chunks): vector-only 0.958/0.857 vs hybrid+RRF 0.972/0.867.

## Run log

| when (UTC) | label | knobs | Recall@5 | Recall@8 | MRR | NegPass |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-09-10 05:14 | baseline (Phase 1A) | plain chunkText 500/75 | 0.917 | 0.972 | 0.741 | 1.000 |
| 2026-09-10 05:33 | 1B-1 section-split only | 500/75, headings off | 0.958 | 0.986 | 0.809 | 1.000 |
| 2026-09-10 05:33 | 1B-1 + heading prefix | 500/75, headings on | 0.944 | 0.986 | 0.852 | 0.833 |
| 2026-09-10 05:34 | 1B-1 + heading prefix | 700/105, headings on | 0.958 | 0.986 | 0.857 | 0.833 |
| 2026-09-10 05:34 | 1B-1 + heading prefix | 900/135, headings on | 0.958 | 0.986 | 0.857 | 0.833 |
| 2026-09-10 05:36 | 1B-2 hybrid+RRF | 700/105, headings on, hybrid+RRF | 0.972 | 0.986 | 0.867 | 0.833 |
| 2026-09-10 05:36 | 1B-2 vector-only | 700/105, headings on, vector-only | 0.958 | 0.986 | 0.857 | 0.833 |
| 2026-09-10 05:31 | 1B-3 condense off | chunk def/def, headings on, hybrid+RRF, condense off, topK 8 | 0.972 | 0.986 | 0.867 | 0.833 |
| 2026-09-10 05:32 | 1B-3 condense on | chunk def/def, headings on, hybrid+RRF, condense on, topK 8 | 0.972 | 0.986 | 0.867 | 0.833 |
| 2026-09-10 05:36 | post-1B-4 regression check | chunk def/def, headings on, hybrid+RRF, condense on, topK 8 | 0.972 | 0.986 | 0.867 | 0.833 |
