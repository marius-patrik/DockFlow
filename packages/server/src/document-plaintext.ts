/**
 * Document plaintext projection (database.md §3): extract the searchable
 * text from a stored document state — Tiptap JSON in wysiwyg mode, the
 * source text in typst/latex/markdown modes — so it can be promoted
 * into `search_chunks` instead of living only inside the JSONB blob.
 * Block-level nodes become line breaks; inline text concatenates.
 */

const MAX_PLAINTEXT_CHARS = 200_000;

function collectText(node: unknown, parts: string[], budget: { chars: number }): void {
  if (budget.chars >= MAX_PLAINTEXT_CHARS || node === null || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const entry of node) collectText(entry, parts, budget);
    return;
  }
  const record = node as Record<string, unknown>;
  if (typeof record.text === 'string') {
    parts.push(record.text);
    budget.chars += record.text.length;
  }
  if (Array.isArray(record.content)) {
    for (const child of record.content) collectText(child, parts, budget);
    // A node with block children ends a line, so adjacent paragraphs,
    // headings and list items stay separate searchable lines.
    if (record.type !== 'doc' && record.content.length > 0) parts.push('\n');
  }
}

export function documentPlaintext(state: { content: unknown; sourceText: string | null }): string {
  if (state.sourceText && state.sourceText.trim()) {
    return state.sourceText.slice(0, MAX_PLAINTEXT_CHARS);
  }
  const parts: string[] = [];
  collectText(state.content, parts, { chars: 0 });
  return parts
    .join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_PLAINTEXT_CHARS);
}
