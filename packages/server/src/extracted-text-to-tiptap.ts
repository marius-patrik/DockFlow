import type { ExtractedPdfPage } from '@dockflow/client/lib/document-types';

/**
 * Heuristic flow of extracted PDF text into a Tiptap JSON document:
 * short lines in a larger-than-body font are not detectable here (no
 * font sizes in the line model), so headings are guessed from shape —
 * short, no terminal punctuation, followed by body text. Everything
 * else becomes paragraphs; hyphenated line breaks are rejoined.
 */
export function extractedTextToTiptap(pages: ExtractedPdfPage[]): unknown {
  const blocks: unknown[] = [];
  const paragraph = (text: string) => ({
    type: 'paragraph',
    content: [{ type: 'text', text }],
  });
  for (const page of pages) {
    let buffer = '';
    const flush = () => {
      if (buffer.trim()) blocks.push(paragraph(buffer.trim()));
      buffer = '';
    };
    for (const line of page.lines) {
      if (!line) {
        flush();
        continue;
      }
      const isHeading =
        line.length <= 80 &&
        !/[.!?:;,]$/.test(line) &&
        line.split(/\s+/).length <= 10 &&
        buffer === '';
      if (isHeading && blocks.length > 0) {
        blocks.push({
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: line }],
        });
        continue;
      }
      if (buffer.endsWith('-')) buffer = buffer.slice(0, -1) + line;
      else buffer = buffer ? `${buffer} ${line}` : line;
      if (/[.!?]$/.test(line) && buffer.length > 200) flush();
    }
    flush();
  }
  if (blocks.length === 0) blocks.push({ type: 'paragraph' });
  return { type: 'doc', content: blocks };
}
