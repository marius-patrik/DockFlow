import type { TiptapNode } from '@dockflow/lib/document-types';
import { noteMark } from './note-mark';
import {
  DEFAULT_NOTE_OPTIONS,
  NOTE_KINDS,
  type NoteEntry,
  type NoteKind,
  type NoteOptions,
} from './references';
import { oneOf } from './references-one-of';
import { str } from './references-str';
import { walkNodes } from './walk-nodes';

export function collectNotes(
  doc: TiptapNode,
  options: NoteOptions = DEFAULT_NOTE_OPTIONS,
): NoteEntry[] {
  const notes: NoteEntry[] = [];
  const counters: Record<NoteKind, number> = { footnote: 0, endnote: 0 };
  walkNodes(doc, (node) => {
    if (node.type !== 'footnoteReference') return;
    const kind = oneOf(node.attrs?.kind, NOTE_KINDS, 'footnote');
    const index = counters[kind]++;
    const customMark = str(node.attrs?.customMark, 20);
    notes.push({
      id: str(node.attrs?.id, 100) || `note-${notes.length + 1}`,
      kind,
      text: str(node.attrs?.text, 10000),
      customMark,
      index,
      mark: noteMark(options.startAt - 1 + index, options.format, customMark || undefined),
    });
  });
  return notes;
}
