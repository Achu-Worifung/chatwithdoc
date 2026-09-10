import { getOpenAiClient } from '../openai-client';
import { countTokens } from './chunk-text';

const MODEL = 'gpt-4o-mini';
// The opening of a document carries the title, abstract, and framing — enough
// to summarise from without paying to send the whole thing.
const MAX_INPUT_TOKENS = 2000;

export interface DocumentMetadata {
  docTitle: string | null;
  summary: string | null;
  keywords: string[];
}

const EMPTY: DocumentMetadata = { docTitle: null, summary: null, keywords: [] };

function headOfText(text: string): string {
  if (countTokens(text) <= MAX_INPUT_TOKENS) return text;
  // Rough char budget — trim, then let the model work with the partial head.
  return text.slice(0, MAX_INPUT_TOKENS * 4);
}

/**
 * One gpt-4o-mini call over the head of a document, producing orientation
 * metadata stored on the Document row and injected into every chat prompt.
 * Best-effort: any failure (no API key, bad JSON, network) returns empty
 * metadata rather than failing the ingestion job.
 */
export async function summarizeDocument(fullText: string): Promise<DocumentMetadata> {
  const head = headOfText(fullText).trim();
  if (!head) return EMPTY;

  try {
    const res = await getOpenAiClient().chat.completions.create({
      model: MODEL,
      temperature: 0,
      max_tokens: 300,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You summarise documents for a retrieval system. Given the start of a document, respond with a JSON object: ' +
            '{"title": string, "summary": string, "keywords": string[]}. ' +
            'title: the document\'s own title if present, else a short descriptive one. ' +
            'summary: 2-4 sentences on what the document is and covers. ' +
            'keywords: 5-10 salient terms. Output only the JSON object.',
        },
        { role: 'user', content: head },
      ],
    });

    const raw = res.choices[0]?.message?.content?.trim();
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as {
      title?: unknown;
      summary?: unknown;
      keywords?: unknown;
    };
    return {
      docTitle: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : null,
      summary:
        typeof parsed.summary === 'string' && parsed.summary.trim() ? parsed.summary.trim() : null,
      keywords: Array.isArray(parsed.keywords)
        ? parsed.keywords.filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
        : [],
    };
  } catch (err) {
    console.warn(`[worker] document summarization failed: ${err instanceof Error ? err.message : err}`);
    return EMPTY;
  }
}
