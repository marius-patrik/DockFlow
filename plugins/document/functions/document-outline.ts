import type { TiptapNode } from '@dockflow/lib/document-types';

/**
 * Outline + plain-text derivation from the already-loaded editor
 * document. UI derivation for navigation, computed client-side for
 * latency; Tiptap<->Typst serialization is server-side
 * (packages/server/src/tiptap-typst.ts).
 */

export interface OutlineEntry {
  level: number;
  text: string;
  /** Index of the top-level block, for scrolling/selection. */
  blockIndex: number;
}

export function nodePlainText(node: TiptapNode): string {
  if (node.type === 'text') return node.text ?? '';
  return (node.content ?? []).map(nodePlainText).join(node.type === 'doc' ? '\n' : '');
}

export function outlineFromDoc(doc: unknown): OutlineEntry[] {
  const root = doc as TiptapNode | null;
  const entries: OutlineEntry[] = [];
  (root?.content ?? []).forEach((node, blockIndex) => {
    if (node.type === 'heading') {
      entries.push({
        level: Number(node.attrs?.level ?? 1),
        text: nodePlainText(node) || '(untitled heading)',
        blockIndex,
      });
    }
  });
  return entries;
}

/** Outline from source text (markdown / typst / latex headings). */
export function outlineFromSource(
  source: string,
  mode: 'markdown' | 'typst' | 'latex',
): Array<{ level: number; text: string; line: number }> {
  const entries: Array<{ level: number; text: string; line: number }> = [];
  source.split('\n').forEach((line, index) => {
    if (mode === 'markdown') {
      const m = /^(#{1,6})\s+(.*)$/.exec(line);
      if (m)
        entries.push({ level: (m[1] ?? '').length, text: (m[2] ?? '').trim(), line: index + 1 });
    } else if (mode === 'typst') {
      const m = /^(={1,6})\s+(.*)$/.exec(line);
      if (m)
        entries.push({ level: (m[1] ?? '').length, text: (m[2] ?? '').trim(), line: index + 1 });
    } else {
      const m = /^\\(chapter|section|subsection|subsubsection)\*?\{([^}]*)\}/.exec(line.trim());
      if (m) {
        const level = { chapter: 1, section: 2, subsection: 3, subsubsection: 4 }[m[1] ?? ''] ?? 2;
        entries.push({ level, text: (m[2] ?? '').trim(), line: index + 1 });
      }
    }
  });
  return entries;
}
