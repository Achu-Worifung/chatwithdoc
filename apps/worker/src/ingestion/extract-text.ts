import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';

export interface ExtractedText {
  /** Per-page text for PDFs (so chunks can carry an exact page number); null otherwise. */
  pages: string[] | null;
  fullText: string;
}

interface PdfPageProxyLike {
  getTextContent: () => Promise<{ items: Array<{ str?: string }> }>;
}

async function extractPdf(buffer: Buffer): Promise<ExtractedText> {
  const pages: string[] = [];
  await pdfParse(buffer, {
    pagerender: async (pageData: PdfPageProxyLike) => {
      const content = await pageData.getTextContent();
      const text = content.items.map((item) => item.str ?? '').join(' ');
      pages.push(text);
      return text;
    },
  });
  return { pages, fullText: pages.join('\n\n') };
}

async function extractDocx(buffer: Buffer): Promise<ExtractedText> {
  const { value } = await mammoth.extractRawText({ buffer });
  return { pages: null, fullText: value };
}

function extractPlainText(buffer: Buffer): ExtractedText {
  return { pages: null, fullText: buffer.toString('utf-8') };
}

export async function extractText(buffer: Buffer, mimeType: string): Promise<ExtractedText> {
  switch (mimeType) {
    case 'application/pdf':
      return extractPdf(buffer);
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      return extractDocx(buffer);
    case 'text/plain':
      return extractPlainText(buffer);
    default:
      throw new Error(`Unsupported mime type: ${mimeType}`);
  }
}
