import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection, Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { type Editor, Extension } from '@tiptap/react';
import { autoCorrectText } from '../../functions/auto-correct-text';
import { autoFormatBlock } from '../../functions/auto-format-block';
import type { AutoCorrectOptions } from '../../functions/autocorrect';
import { formattingSignature } from '../../functions/formatting-signature';
import { normalizeAutoCorrectOptions } from '../../functions/normalize-auto-correct-options';

/**
 * Editor-side Editing helpers (parity §2): selection highlights
 * (similar formatting / objects / rectangular), object inventory for
 * the Selection pane, AutoFormat Document, and AutoCorrect/AutoText
 * persistence. Pure text rules live in lib/document/autocorrect.ts.
 */

export interface EditingRange {
  from: number;
  to: number;
  node?: boolean;
}

export const editingHighlightKey = new PluginKey<EditingRange[]>('documentEditingHighlight');

export const EditingHighlightExtension = Extension.create({
  name: 'editingHighlight',
  addGlobalAttributes() {
    return [
      {
        types: ['image', 'table', 'horizontalRule'],
        attributes: {
          selectionHidden: {
            default: false,
            parseHTML: (element: HTMLElement) =>
              element.getAttribute('data-selection-hidden') === 'true',
            renderHTML: (attributes: Record<string, unknown>) =>
              attributes.selectionHidden ? { 'data-selection-hidden': 'true' } : {},
          },
        },
      },
    ];
  },
  addProseMirrorPlugins() {
    return [
      new Plugin<EditingRange[]>({
        key: editingHighlightKey,
        state: {
          init: () => [],
          apply: (tr, value) => {
            const meta = tr.getMeta(editingHighlightKey) as EditingRange[] | undefined;
            if (meta !== undefined) return meta;
            return tr.docChanged ? [] : value;
          },
        },
        props: {
          decorations: (state) => {
            const ranges = editingHighlightKey.getState(state) ?? [];
            if (!ranges.length) return null;
            return DecorationSet.create(
              state.doc,
              ranges.map((range) =>
                range.node
                  ? Decoration.node(range.from, range.to, {
                      class: 'dockflow-doc-object-selected',
                    })
                  : Decoration.inline(range.from, range.to, {
                      class: 'dockflow-doc-editing-selection',
                    }),
              ),
            );
          },
        },
      }),
    ];
  },
});

export function setEditingHighlight(editor: Editor, ranges: EditingRange[]): void {
  editor.view.dispatch(editor.state.tr.setMeta(editingHighlightKey, ranges));
}

const AUTOCORRECT_KEY = 'dockflow-document-autocorrect';
const AUTOTEXT_KEY = 'dockflow-document-autotext';

export function loadAutoCorrectOptions(): AutoCorrectOptions {
  try {
    return normalizeAutoCorrectOptions(JSON.parse(readScopedMirror(AUTOCORRECT_KEY) ?? 'null'));
  } catch (error) {
    ignoreCaughtError(
      'read document autocorrect options',
      error,
      'unreadable autocorrect options read as the defaults',
    );
    return normalizeAutoCorrectOptions(null);
  }
}

export function saveAutoCorrectOptions(options: AutoCorrectOptions): void {
  try {
    writeScopedMirror(AUTOCORRECT_KEY, JSON.stringify(options));
  } catch {
    // storage unavailable; options stay session-local
  }
}

export function loadUserAutoText(): Record<string, string> {
  try {
    const raw = JSON.parse(readScopedMirror(AUTOTEXT_KEY) ?? '{}') as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(raw).filter(([, value]) => typeof value === 'string'),
    ) as Record<string, string>;
  } catch (error) {
    ignoreCaughtError(
      'read document autotext entries',
      error,
      'unreadable autotext entries read as empty',
    );
    return {};
  }
}

export function saveUserAutoText(entries: Record<string, string>): void {
  try {
    writeScopedMirror(AUTOTEXT_KEY, JSON.stringify(entries));
  } catch {
    // storage unavailable; entries stay session-local
  }
}

export interface DocumentObject {
  pos: number;
  end: number;
  type: string;
  label: string;
  hidden: boolean;
}

const OBJECT_TYPES = new Set(['image', 'table', 'horizontalRule']);

/** Selection pane inventory: images, tables, rules in document order. */
export function collectDocumentObjects(editor: Editor): DocumentObject[] {
  const objects: DocumentObject[] = [];
  const counts = new Map<string, number>();
  editor.state.doc.descendants((node, pos) => {
    if (!OBJECT_TYPES.has(node.type.name)) return true;
    const count = (counts.get(node.type.name) ?? 0) + 1;
    counts.set(node.type.name, count);
    const alt = typeof node.attrs.alt === 'string' && node.attrs.alt ? `: ${node.attrs.alt}` : '';
    objects.push({
      pos,
      end: pos + node.nodeSize,
      type: node.type.name,
      label: `${node.type.name} ${count}${alt}`,
      hidden: node.attrs.selectionHidden === true,
    });
    return false;
  });
  return objects;
}

export function selectDocumentObject(editor: Editor, object: DocumentObject): void {
  setEditingHighlight(editor, [{ from: object.pos, to: object.end, node: true }]);
  const node = editor.state.doc.nodeAt(object.pos);
  if (node && NodeSelection.isSelectable(node)) {
    editor.view.dispatch(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, object.pos)),
    );
  } else {
    editor
      .chain()
      .focus()
      .setTextSelection(object.pos + 1)
      .scrollIntoView()
      .run();
  }
  editor.commands.focus();
}

export function toggleDocumentObjectHidden(editor: Editor, object: DocumentObject): void {
  const node = editor.state.doc.nodeAt(object.pos);
  if (!node) return;
  editor.view.dispatch(
    editor.state.tr.setNodeMarkup(object.pos, undefined, {
      ...node.attrs,
      selectionHidden: !object.hidden,
    }),
  );
}

/** Reorder: swap the object's top-level block with its neighbour. */
export function moveDocumentObject(
  editor: Editor,
  object: DocumentObject,
  direction: -1 | 1,
): void {
  const { doc } = editor.state;
  const blocks: Array<{ pos: number; node: PMNode }> = [];
  doc.forEach((node, offset) => {
    blocks.push({ pos: offset, node });
  });
  const index = blocks.findIndex(
    (block) => object.pos >= block.pos && object.pos < block.pos + block.node.nodeSize,
  );
  const target = index + direction;
  if (index < 0 || target < 0 || target >= blocks.length) return;
  const current = blocks[index];
  const neighbour = blocks[target];
  if (!current || !neighbour) return;
  const from = Math.min(current.pos, neighbour.pos);
  const to = Math.max(current.pos + current.node.nodeSize, neighbour.pos + neighbour.node.nodeSize);
  const ordered =
    direction === -1 ? [current.node, neighbour.node] : [neighbour.node, current.node];
  editor.view.dispatch(editor.state.tr.replaceWith(from, to, ordered));
}

/** Word Select > Select Text With Similar Formatting. */
export function selectSimilarFormatting(editor: Editor): number {
  const { selection, doc } = editor.state;
  let signature: string | null = null;
  doc.nodesBetween(selection.from, selection.to, (node) => {
    if (signature === null && node.isText) {
      signature = formattingSignature(
        node.marks.map((mark) => ({ type: mark.type.name, attrs: mark.attrs })),
      );
    }
    return signature === null;
  });
  if (signature === null) {
    const $from = selection.$from;
    signature = formattingSignature(
      ($from.marks() ?? []).map((mark) => ({ type: mark.type.name, attrs: mark.attrs })),
    );
  }
  const ranges: EditingRange[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return true;
    const nodeSignature = formattingSignature(
      node.marks.map((mark) => ({ type: mark.type.name, attrs: mark.attrs })),
    );
    if (nodeSignature === signature) ranges.push({ from: pos, to: pos + node.text.length });
    return false;
  });
  setEditingHighlight(editor, ranges);
  const first = ranges[0];
  if (first) {
    editor.view.dispatch(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, first.from, first.to)),
    );
    editor.commands.focus();
  }
  return ranges.length;
}

/** Word Select > Select Objects. */
export function selectAllObjects(editor: Editor): number {
  const objects = collectDocumentObjects(editor);
  setEditingHighlight(
    editor,
    objects.map((object) => ({ from: object.pos, to: object.end, node: true })),
  );
  if (objects[0]) selectDocumentObject(editor, objects[0]);
  return objects.length;
}

function correctedInline(editor: Editor, node: PMNode, options: AutoCorrectOptions): PMNode[] {
  const out: PMNode[] = [];
  node.content.forEach((child) => {
    if (child.isText && child.text) {
      const corrected = autoCorrectText(child.text, options);
      if (corrected) out.push(editor.state.schema.text(corrected, child.marks));
    } else {
      out.push(child);
    }
  });
  return out;
}

/**
 * AutoFormat Document command: structural patterns (# heading,
 * * bullet, 1. numbered, > quote, --- rule) plus the AutoCorrect
 * text pass over every paragraph/heading, in one transaction.
 */
export function autoFormatDocument(editor: Editor, options: AutoCorrectOptions): number {
  const { schema, doc } = editor.state;
  const replacements: Array<{ from: number; to: number; node: PMNode }> = [];
  doc.forEach((node, offset) => {
    if (node.type.name !== 'paragraph' && node.type.name !== 'heading') return;
    const text = node.textContent;
    const block = node.type.name === 'paragraph' ? autoFormatBlock(text) : null;
    const inline = correctedInline(editor, node, options);
    // Structural conversion drops the marker prefix from the text.
    const stripMarker = (nodes: PMNode[]): PMNode[] => {
      if (!block) return nodes;
      const markerLength = text.length - block.text.length;
      let remaining = markerLength;
      const stripped: PMNode[] = [];
      for (const child of nodes) {
        if (remaining > 0 && child.isText && child.text) {
          if (child.text.length <= remaining) {
            remaining -= child.text.length;
            continue;
          }
          stripped.push(schema.text(child.text.slice(remaining), child.marks));
          remaining = 0;
        } else {
          stripped.push(child);
        }
      }
      return stripped;
    };
    const content = stripMarker(inline);
    let replacement: PMNode | null = null;
    if (block?.kind === 'horizontalRule') {
      replacement = schema.nodes.horizontalRule?.create() ?? null;
    } else if (block?.kind.startsWith('heading')) {
      replacement =
        schema.nodes.heading?.create({ level: Number(block.kind.slice(-1)) }, content) ?? null;
    } else if (block?.kind === 'bullet' || block?.kind === 'ordered') {
      const listType = block.kind === 'bullet' ? 'bulletList' : 'orderedList';
      const paragraph = schema.nodes.paragraph?.create(null, content);
      const item = paragraph ? schema.nodes.listItem?.create(null, paragraph) : null;
      replacement = item ? (schema.nodes[listType]?.create(null, item) ?? null) : null;
    } else if (block?.kind === 'quote') {
      const paragraph = schema.nodes.paragraph?.create(null, content);
      replacement = paragraph ? (schema.nodes.blockquote?.create(null, paragraph) ?? null) : null;
    } else if (inline.some((child, i) => child.text !== node.content.child(i)?.text)) {
      replacement = node.type.create(node.attrs, inline);
    }
    if (replacement) {
      replacements.push({ from: offset, to: offset + node.nodeSize, node: replacement });
    }
  });
  if (!replacements.length) return 0;
  let tr = editor.state.tr;
  for (const replacement of [...replacements].reverse()) {
    tr = tr.replaceWith(replacement.from, replacement.to, replacement.node);
  }
  editor.view.dispatch(tr);
  return replacements.length;
}
