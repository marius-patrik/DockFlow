import type { VectorDocument } from './model';

/** Next-style chain for consecutive paragraphs (cycle-safe). */
export function nextStyleChain(doc: VectorDocument, startStyleId: string, count: number): string[] {
  const out: string[] = [];
  let cursor: string | undefined = startStyleId;
  for (let i = 0; i < count && cursor; i++) {
    out.push(cursor);
    cursor = doc.paragraphStyles.find((s) => s.id === cursor)?.nextStyleId ?? cursor;
    if (out.length > 1 && cursor === out[out.length - 1]) break;
  }
  return out;
}
