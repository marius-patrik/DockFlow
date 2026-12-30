import { TextSelection } from '@tiptap/pm/state';
import { type Editor, useEditor } from '@tiptap/react';
import { followDocumentLink } from '@/components/document/DocumentLinksBar';
import { preparePictureNode } from '@/components/document/DocumentPictureBar';
import { REVIEW_AUTHOR_KEY, TRACK_CHANGES_KEY } from '@/components/document/DocumentReviewBar';
import type { EditingRange } from '@/components/document/document-editing';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { autoCorrectBeforeCursor } from '@/lib/document/auto-correct-before-cursor';
import type { AutoCorrectOptions } from '@/lib/document/autocorrect';
import { paragraphRangeAt } from '@/lib/document/paragraph-range-at';
import { sentenceRangeAt } from '@/lib/document/sentence-range-at';
import { wordRangeAt } from '@/lib/document/word-range-at';
import type { useTRPCClient } from '@/lib/trpc';
import { wysiwygEditorExtensions } from './wysiwyg-editor-extensions';

interface UseWysiwygEditorInstanceOptions {
  initialDoc: unknown;
  autoCorrectRef: import('react').RefObject<AutoCorrectOptions>;
  editorInstanceRef: import('react').RefObject<Editor | null>;
  trpcClientRef: import('react').RefObject<ReturnType<typeof useTRPCClient>>;
  callbacks: import('react').RefObject<{
    onChange: (doc: unknown, html: string) => void;
    onCounts: (words: number, characters: number) => void;
  }>;
  selectionChangeRef: import('react').RefObject<() => void>;
  lastEditPositionsRef: import('react').RefObject<number[]>;
  lastEditCycleRef: import('react').RefObject<number>;
  rectRangesRef: import('react').RefObject<EditingRange[]>;
  lastEditRef: import('react').RefObject<
    | { kind: 'text'; text: string; marks: never[] }
    | { kind: 'mark'; name: string; attrs: Record<string, unknown> }
    | null
  >;
  undoGroupRef: import('react').RefObject<{ label: string; at: number }>;
  setUndoLabels: import('react').Dispatch<import('react').SetStateAction<string[]>>;
}

export function useWysiwygEditorInstance({
  initialDoc,
  autoCorrectRef,
  editorInstanceRef,
  trpcClientRef,
  callbacks,
  selectionChangeRef,
  lastEditPositionsRef,
  lastEditCycleRef,
  rectRangesRef,
  lastEditRef,
  undoGroupRef,
  setUndoLabels,
}: UseWysiwygEditorInstanceOptions) {
  const editor = useEditor({
    extensions: wysiwygEditorExtensions(),
    content: (initialDoc as never) ?? { type: 'doc', content: [{ type: 'paragraph' }] },
    editorProps: {
      // AutoCorrect as you type: on a word-boundary trigger, correct
      // the completed word (capitalisation, replacements, math).
      handleTextInput: (view, from, to, text) => {
        // Track changes (§9): inserted text carries a revision mark.
        if (readScopedMirror(TRACK_CHANGES_KEY) === '1' && from === to) {
          const mark = view.state.schema.marks.revision?.create({
            id: `rev-${Date.now().toString(36)}`,
            kind: 'insert',
            author: readScopedMirror(REVIEW_AUTHOR_KEY) ?? '',
            createdAt: Date.now(),
            detail: '',
          });
          if (mark) {
            const tr = view.state.tr.replaceWith(
              from,
              to,
              view.state.schema.text(text, [...view.state.doc.resolve(from).marks(), mark]),
            );
            tr.setSelection(TextSelection.create(tr.doc, from + text.length));
            view.dispatch(tr);
            return true;
          }
        }
        if (from !== to || !/^[\s.,;:!?)]$/.test(text)) return false;
        const $from = view.state.doc.resolve(from);
        if (!$from.parent.isTextblock) return false;
        const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼');
        const edit = autoCorrectBeforeCursor(before, autoCorrectRef.current);
        if (!edit) return false;
        const start = from - edit.fromEnd;
        const marks = view.state.doc.resolve(start).marks();
        const tr = view.state.tr
          .replaceWith(start, from, view.state.schema.text(edit.text, marks))
          .setMeta('dockflow-autocorrect', true);
        tr.setSelection(TextSelection.create(tr.doc, start + edit.text.length));
        view.dispatch(tr);
        return false;
      },
      handleDOMEvents: {
        // Word click-count selection: double word, triple sentence,
        // quadruple paragraph.
        click: (view, event) => {
          // Ctrl+click follows a hyperlink (Word behaviour).
          if ((event.ctrlKey || event.metaKey) && event.detail === 1) {
            const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
            const linkMark = at
              ? view.state.doc
                  .resolve(at.pos)
                  .marks()
                  .find((mark) => mark.type.name === 'link')
              : undefined;
            if (linkMark && editorInstanceRef.current) {
              event.preventDefault();
              followDocumentLink(
                editorInstanceRef.current,
                String(linkMark.attrs.href ?? ''),
                typeof linkMark.attrs.target === 'string' ? linkMark.attrs.target : null,
              );
              return true;
            }
            return false;
          }
          if (event.detail < 2 || event.altKey) return false;
          const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
          if (!at) return false;
          const $pos = view.state.doc.resolve(at.pos);
          if (!$pos.parent.isTextblock) return false;
          const blockText = $pos.parent.textBetween(0, $pos.parent.content.size, undefined, '￼');
          const range =
            event.detail === 2
              ? wordRangeAt(blockText, $pos.parentOffset)
              : event.detail === 3
                ? sentenceRangeAt(blockText, $pos.parentOffset)
                : paragraphRangeAt(blockText, $pos.parentOffset);
          const start = $pos.start();
          event.preventDefault();
          view.dispatch(
            view.state.tr.setSelection(
              TextSelection.create(view.state.doc, start + range.from, start + range.to),
            ),
          );
          view.focus();
          return true;
        },
        // Rectangular selection: Alt+drag highlights one range per
        // visual line; Delete removes them, Ctrl+C copies joined.
        mousedown: (view, event) => {
          if (!event.altKey) return false;
          event.preventDefault();
          const startX = event.clientX;
          const startY = event.clientY;
          const lineHeight = Number.parseFloat(getComputedStyle(view.dom).lineHeight) || 20;
          const onMove = (move: MouseEvent) => {
            const left = Math.min(startX, move.clientX);
            const right = Math.max(startX, move.clientX);
            const top = Math.min(startY, move.clientY);
            const bottom = Math.max(startY, move.clientY);
            const ranges: EditingRange[] = [];
            for (let y = top; y <= bottom; y += lineHeight) {
              const a = view.posAtCoords({ left, top: y });
              const b = view.posAtCoords({ left: right, top: y });
              if (a && b && a.pos !== b.pos) {
                ranges.push({ from: Math.min(a.pos, b.pos), to: Math.max(a.pos, b.pos) });
              }
            }
            rectRangesRef.current = ranges;
            view.dispatch(view.state.tr.setMeta('documentEditingHighlight', ranges));
          };
          const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
            view.focus();
          };
          window.addEventListener('mousemove', onMove);
          window.addEventListener('mouseup', onUp);
          return true;
        },
      },
      // Paste/drop pictures straight into the document; bytes go
      // through the server prepare path (TIFF converts, size caps).
      handlePaste: (view, event) => {
        const files = [...(event.clipboardData?.files ?? [])].filter((file) =>
          file.type.startsWith('image/'),
        );
        if (files.length === 0) return false;
        event.preventDefault();
        void (async () => {
          for (const file of files) {
            const node = await preparePictureNode(trpcClientRef.current, file).catch((error) => {
              reportCaughtError('prepare pasted document picture', error);
              return null;
            });
            if (!node) continue;
            view.dispatch(view.state.tr.replaceSelectionWith(view.state.schema.nodeFromJSON(node)));
            view.focus();
          }
        })();
        return true;
      },
      handleDrop: (view, event) => {
        const files = [...(event.dataTransfer?.files ?? [])].filter((file) =>
          file.type.startsWith('image/'),
        );
        if (files.length === 0) return false;
        event.preventDefault();
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
        void (async () => {
          for (const file of files) {
            const node = await preparePictureNode(trpcClientRef.current, file).catch((error) => {
              reportCaughtError('prepare dropped document picture', error);
              return null;
            });
            if (!node) continue;
            const pos = at?.pos ?? view.state.selection.from;
            view.dispatch(view.state.tr.insert(pos, view.state.schema.nodeFromJSON(node)));
            view.focus();
          }
        })();
        return true;
      },
    },
    onUpdate: ({ editor: current }) => {
      callbacks.current.onChange(current.getJSON(), current.getHTML());
      const storage = current.storage.characterCount as
        | { words: () => number; characters: () => number }
        | undefined;
      if (storage) callbacks.current.onCounts(storage.words(), storage.characters());
    },
    onSelectionUpdate: () => selectionChangeRef.current(),
    onTransaction: ({ transaction: tr }) => {
      if (!tr.docChanged || tr.getMeta('history$')) return;
      // Shift+F5 last-edit cycle (Word: last three edit locations).
      const editPos = tr.selection.from;
      const positions = lastEditPositionsRef.current.filter((pos) => Math.abs(pos - editPos) > 1);
      lastEditPositionsRef.current = [editPos, ...positions].slice(0, 3);
      lastEditCycleRef.current = 0;
      // Undo-dropdown labels + F4 repeat source, from the steps.
      let label = 'Edit';
      for (const step of tr.steps) {
        const record = step as unknown as Record<string, unknown>;
        const slice = record.slice as
          | {
              content: {
                textBetween: (f: number, t: number) => string;
                size: number;
                firstChild: { marks: never[] } | null;
              };
            }
          | undefined;
        const mark = record.mark as
          | { type: { name: string }; attrs: Record<string, unknown> }
          | undefined;
        if (mark) {
          label = 'Formatting';
          lastEditRef.current = { kind: 'mark', name: mark.type.name, attrs: mark.attrs };
        } else if (slice && slice.content.size > 0) {
          const inserted = slice.content.textBetween(0, slice.content.size);
          label = inserted && inserted.length <= 2 ? 'Typing' : 'Insert';
          if (inserted && !tr.getMeta('dockflow-autocorrect')) {
            lastEditRef.current = {
              kind: 'text',
              text: inserted,
              marks: slice.content.firstChild?.marks ?? [],
            };
          }
        } else {
          label = 'Delete';
        }
      }
      if (tr.getMeta('dockflow-autocorrect')) label = 'AutoCorrect';
      const now = Date.now();
      const grouped = undoGroupRef.current.label === label && now - undoGroupRef.current.at < 1000;
      undoGroupRef.current = { label, at: now };
      if (!grouped) setUndoLabels((labels) => [...labels.slice(-49), label]);
    },
  });
  return editor;
}
