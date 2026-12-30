/** Extracted from WysiwygEditor (ratchet split); behaviour unchanged. */

import { TextSelection } from '@tiptap/pm/state';
import type { Editor } from '@tiptap/react';
import { useCallback, useEffect, useRef } from 'react';
import {
  applyContentControlDesign,
  loadContentControlsSettings,
} from '@/components/document/DocumentContentControlsBar';
import {
  applyFieldDisplay,
  type FieldsSettings,
  navigateField,
  saveFieldsSettings,
  setSelectedFieldLocked,
  unlinkSelectedField,
  updateAllEditorFields,
} from '@/components/document/DocumentFieldsBar';
import type { DocumentFindMode } from '@/components/document/DocumentFindBar';
import type { DocumentLinksTab } from '@/components/document/DocumentLinksBar';
import { TRACK_CHANGES_KEY } from '@/components/document/DocumentReviewBar';
import type { DocumentSymbolsTab } from '@/components/document/DocumentSymbolsBar';
import { type EditingRange, setEditingHighlight } from '@/components/document/document-editing';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { getAccountLocale } from '@/lib/date-time/get-account-locale';
import { EXTEND_LEVELS } from '@/lib/document/autocorrect';
import { type ChangeCaseMode, changeCase } from '@/lib/document/change-case';
import { expandAutoText } from '@/lib/document/expand-auto-text';
import { extendRangeAt } from '@/lib/document/extend-range-at';
import { growFontSize } from '@/lib/document/grow-font-size';
import { normalizeCharacterFormat } from '@/lib/document/normalize-character-format';
import { normalizeParagraphFormat } from '@/lib/document/normalize-paragraph-format';
import type { CapturedFormatting } from '@/lib/document/styles';
import type { ViewSettings } from '@/lib/document/view';
import type { WysiwygApi } from './WysiwygEditor';
import { findInEditor, formattingMarksKey, PARAGRAPH_FORMAT_ATTRS } from './wysiwyg-extensions';

interface UseWysiwygEditorEffectsOptions {
  findSignal: number;
  onReady: (api: WysiwygApi | null) => void;
  editor: Editor | null;
  setFindMode: import('react').Dispatch<import('react').SetStateAction<DocumentFindMode | null>>;
  setEditorPaneOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  setReviewTab: import('react').Dispatch<
    import('react').SetStateAction<'comments' | 'tracking' | 'thesaurus' | 'word-count' | null>
  >;
  setFieldsOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  setFieldsSettings: import('react').Dispatch<import('react').SetStateAction<FieldsSettings>>;
  fieldsSettingsRef: import('react').RefObject<FieldsSettings>;
  setViewSettings: import('react').Dispatch<import('react').SetStateAction<ViewSettings>>;
  userAutoTextRef: import('react').RefObject<Record<string, string>>;
  extendRef: import('react').RefObject<{ level: number; anchor: number }>;
  lastEditPositionsRef: import('react').RefObject<number[]>;
  lastEditCycleRef: import('react').RefObject<number>;
  rectRangesRef: import('react').RefObject<EditingRange[]>;
  lastEditRef: import('react').RefObject<
    | { kind: 'text'; text: string; marks: never[] }
    | { kind: 'mark'; name: string; attrs: Record<string, unknown> }
    | null
  >;
  setLinksTab: import('react').Dispatch<import('react').SetStateAction<DocumentLinksTab | null>>;
  setSymbolsTab: import('react').Dispatch<
    import('react').SetStateAction<DocumentSymbolsTab | null>
  >;
  setShowMarks: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  callbacks: import('react').RefObject<{
    onChange: (doc: unknown, html: string) => void;
    onCounts: (words: number, characters: number) => void;
  }>;
  styleActionsRef: import('react').RefObject<{
    applyParagraphStyle: (styleId: string) => void;
    applyCharacterStyle: (styleId: string | null) => void;
    clearDirectFormatting: () => void;
    clearStyleKeepingDirect: () => void;
    insertStyleSeparator: () => void;
    currentParagraphStyleId: () => string;
    captureFormatting: () => CapturedFormatting;
  } | null>;
}

export function useWysiwygEditorEffects({
  findSignal,
  onReady,
  editor,
  setFindMode,
  setEditorPaneOpen,
  setReviewTab,
  setFieldsOpen,
  setFieldsSettings,
  fieldsSettingsRef,
  setViewSettings,
  userAutoTextRef,
  extendRef,
  lastEditPositionsRef,
  lastEditCycleRef,
  rectRangesRef,
  lastEditRef,
  setLinksTab,
  setSymbolsTab,
  setShowMarks,
  callbacks,
  styleActionsRef,
}: UseWysiwygEditorEffectsOptions) {
  useEffect(() => {
    if (editor) {
      applyFieldDisplay(editor, fieldsSettingsRef.current);
      applyContentControlDesign(editor, loadContentControlsSettings().designMode);
    }
  }, [editor, fieldsSettingsRef]);

  // Register once per editor instance; always call the latest onReady.
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);
  useEffect(() => {
    if (!editor) return;
    const storage = editor.storage.characterCount as
      | { words: () => number; characters: () => number }
      | undefined;
    if (storage) callbacks.current.onCounts(storage.words(), storage.characters());
    onReadyRef.current({
      editor,
      applyParagraphStyle: (styleId) => styleActionsRef.current?.applyParagraphStyle(styleId),
      applyCharacterStyle: (styleId) => styleActionsRef.current?.applyCharacterStyle(styleId),
      clearDirectFormatting: () => styleActionsRef.current?.clearDirectFormatting(),
      clearStyleKeepingDirect: () => styleActionsRef.current?.clearStyleKeepingDirect(),
      insertStyleSeparator: () => styleActionsRef.current?.insertStyleSeparator(),
      currentParagraphStyleId: () => styleActionsRef.current?.currentParagraphStyleId() ?? 'normal',
      captureFormatting: () =>
        styleActionsRef.current?.captureFormatting() ?? {
          paragraphStyleId: 'normal',
          characterStyleId: null,
          textAlign: null,
          paragraph: {},
          character: {},
        },
      findNext: (query) => findInEditor(editor, query),
      selectQuote: (quote) => findInEditor(editor, quote, false),
      scrollToBlock: (blockIndex) => {
        let index = 0;
        let targetPos: number | null = null;
        editor.state.doc.forEach((node, offset) => {
          if (index === blockIndex) targetPos = offset + 1;
          index += 1;
          void node;
        });
        if (targetPos !== null) {
          editor.chain().focus().setTextSelection(targetPos).scrollIntoView().run();
        }
      },
    });
    return () => onReadyRef.current(null);
  }, [editor, callbacks, styleActionsRef]);

  useEffect(() => {
    if (findSignal > 0) setFindMode('find');
  }, [findSignal, setFindMode]);

  const applyChangeCase = useCallback(
    (mode: ChangeCaseMode) => {
      if (!editor) return;
      const { from, to } = editor.state.selection;
      if (from === to) return;
      const replacements: Array<{ from: number; to: number; text: string; marks: never[] }> = [];
      editor.state.doc.nodesBetween(from, to, (node, pos) => {
        if (!node.isText || !node.text) return true;
        const start = Math.max(from, pos);
        const end = Math.min(to, pos + node.text.length);
        const slice = node.text.slice(start - pos, end - pos);
        replacements.push({
          from: start,
          to: end,
          text: changeCase(slice, mode),
          marks: node.marks as never[],
        });
        return true;
      });
      let tr = editor.state.tr;
      for (const replacement of [...replacements].reverse()) {
        tr = tr.replaceWith(
          replacement.from,
          replacement.to,
          editor.state.schema.text(replacement.text, replacement.marks),
        );
      }
      editor.view.dispatch(tr);
      editor.commands.focus();
    },
    [editor],
  );

  const toggleShowMarks = useCallback(() => {
    if (!editor) return;
    setShowMarks((current) => {
      const next = !current;
      editor.view.dispatch(editor.state.tr.setMeta(formattingMarksKey, next));
      return next;
    });
  }, [editor, setShowMarks]);

  // Word Ctrl+Shift+8 toggles formatting marks.
  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    const onKeyDown = (event: KeyboardEvent) => {
      // Rectangular selection: Delete removes, Ctrl+C copies lines.
      if (rectRangesRef.current.length > 0) {
        if (event.key === 'Delete' || event.key === 'Backspace') {
          event.preventDefault();
          let tr = editor.state.tr;
          for (const range of [...rectRangesRef.current].reverse()) {
            tr = tr.delete(range.from, range.to);
          }
          rectRangesRef.current = [];
          editor.view.dispatch(tr.setMeta('documentEditingHighlight', []));
          return;
        }
        if ((event.ctrlKey || event.metaKey) && event.code === 'KeyC') {
          event.preventDefault();
          const lines = rectRangesRef.current.map((range) =>
            editor.state.doc.textBetween(range.from, range.to, ' '),
          );
          void navigator.clipboard?.writeText(lines.join('\n')).catch((error) => {
            reportCaughtError('copy document rectangle selection to clipboard', error);
          });
          return;
        }
        if (event.key === 'Escape') {
          rectRangesRef.current = [];
          setEditingHighlight(editor, []);
          return;
        }
      }
      // F8 extend selection (word → sentence → paragraph → document),
      // Shift+F8 shrink, Escape cancel.
      if (event.code === 'F8') {
        event.preventDefault();
        const extend = extendRef.current;
        if (extend.level < 0) {
          extend.anchor = editor.state.selection.from;
          extend.level = 0;
        } else {
          extend.level = event.shiftKey
            ? Math.max(0, extend.level - 1)
            : Math.min(EXTEND_LEVELS.length - 1, extend.level + 1);
        }
        const level = EXTEND_LEVELS[extend.level] ?? 'word';
        if (level === 'document') {
          editor.chain().focus().selectAll().run();
        } else {
          const $anchor = editor.state.doc.resolve(extend.anchor);
          const blockText = $anchor.parent.textBetween(
            0,
            $anchor.parent.content.size,
            undefined,
            '￼',
          );
          const range = extendRangeAt(blockText, $anchor.parentOffset, level);
          const start = $anchor.start();
          editor
            .chain()
            .focus()
            .setTextSelection({ from: start + range.from, to: start + range.to })
            .run();
        }
        return;
      }
      if (event.key === 'Escape') extendRef.current.level = -1;
      // F7 opens the Editor proofing pane.
      if (event.code === 'F7' && event.shiftKey) {
        event.preventDefault();
        setReviewTab('thesaurus');
        return;
      }
      if (event.code === 'F7') {
        event.preventDefault();
        setEditorPaneOpen(true);
        return;
      }
      // Fields (§11): Ctrl+F9 insert, F9 update all, Alt+F9 codes,
      // F11/Shift+F11 navigate, Ctrl+F11 lock, Ctrl+Shift+F11 unlock,
      // Ctrl+Shift+F9 unlink.
      if (event.code === 'F9' && (event.ctrlKey || event.metaKey) && event.shiftKey) {
        event.preventDefault();
        unlinkSelectedField(editor);
        return;
      }
      if (event.code === 'F9' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        setFieldsOpen(true);
        return;
      }
      if (event.code === 'F9' && event.altKey) {
        event.preventDefault();
        const next = {
          ...fieldsSettingsRef.current,
          showCodes: !fieldsSettingsRef.current.showCodes,
        };
        setFieldsSettings(next);
        saveFieldsSettings(next);
        applyFieldDisplay(editor, next);
        return;
      }
      if (event.code === 'F9') {
        event.preventDefault();
        updateAllEditorFields(editor);
        return;
      }
      if (event.code === 'F11' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        setSelectedFieldLocked(editor, !event.shiftKey);
        return;
      }
      if (event.code === 'F11') {
        event.preventDefault();
        navigateField(editor, event.shiftKey ? -1 : 1);
        return;
      }
      // Review (§9): Ctrl+Alt+M comment, Ctrl+Shift+E track changes.
      if ((event.ctrlKey || event.metaKey) && event.altKey && event.code === 'KeyM') {
        event.preventDefault();
        setReviewTab('comments');
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.code === 'KeyE') {
        event.preventDefault();
        const on = readScopedMirror(TRACK_CHANGES_KEY) !== '1';
        writeScopedMirror(TRACK_CHANGES_KEY, on ? '1' : '0');
        setReviewTab('tracking');
        return;
      }
      // F3 expands the AutoText entry named before the cursor.
      if (event.code === 'F3') {
        event.preventDefault();
        const { from, empty } = editor.state.selection;
        if (!empty) return;
        const $from = editor.state.doc.resolve(from);
        const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼');
        const words = before.split(/\s+/).filter(Boolean);
        for (let take = Math.min(4, words.length); take >= 1; take -= 1) {
          const name = words.slice(-take).join(' ');
          const expansion = expandAutoText(name, userAutoTextRef.current);
          if (expansion !== null) {
            editor
              .chain()
              .focus()
              .insertContentAt({ from: from - name.length, to: from }, expansion)
              .run();
            break;
          }
        }
        return;
      }
      // F4 repeats the last edit (typed text or formatting mark).
      if (event.code === 'F4') {
        event.preventDefault();
        const last = lastEditRef.current;
        if (!last) return;
        if (last.kind === 'mark') {
          editor.chain().focus().toggleMark(last.name, last.attrs).run();
        } else {
          const { from, to } = editor.state.selection;
          const tr = editor.state.tr.replaceWith(
            from,
            to,
            editor.state.schema.text(last.text, last.marks),
          );
          tr.setSelection(TextSelection.create(tr.doc, from + last.text.length));
          editor.view.dispatch(tr);
          editor.commands.focus();
        }
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.code === 'Digit8') {
        event.preventDefault();
        toggleShowMarks();
        return;
      }
      // Word Alt+= starts a new equation.
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === 'Equal') {
        event.preventDefault();
        event.stopPropagation();
        setSymbolsTab('equation');
        return;
      }
      // Word Ctrl+K inserts/edits a hyperlink (editor-scoped; the
      // shell palette keeps Cmd+K outside the document).
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.shiftKey &&
        !event.altKey &&
        event.code === 'KeyK'
      ) {
        event.preventDefault();
        event.stopPropagation();
        setLinksTab('hyperlink');
        return;
      }
      // §19 Keyboard Shortcuts (slice 19): formatting, paragraph,
      // styles, insert fields, navigation, view, symbols.
      {
        const mod = event.ctrlKey || event.metaKey;
        const paraType = editor.isActive('heading') ? 'heading' : 'paragraph';
        const paraAttrs = () => normalizeParagraphFormat(editor.getAttributes(paraType));
        const setPara = (attrs: Record<string, unknown>) =>
          editor.chain().focus().updateAttributes(paraType, attrs).run();
        const insertField = (instruction: string, result: string) =>
          editor
            .chain()
            .focus()
            .insertContent({ type: 'field', attrs: { instruction, result, locked: false } })
            .run();
        const insertText = (text: string) => editor.chain().focus().insertContent(text).run();
        let handled = true;
        if (mod && event.shiftKey && event.code === 'KeyW') {
          const current = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
          editor
            .chain()
            .focus()
            .setUnderline()
            .setMark('characterFormat', { ...current, underlineStyle: 'single' })
            .run();
        } else if (mod && event.shiftKey && event.code === 'KeyD') {
          const current = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
          editor
            .chain()
            .focus()
            .setUnderline()
            .setMark('characterFormat', { ...current, underlineStyle: 'double' })
            .run();
        } else if (mod && !event.shiftKey && !event.altKey && event.code === 'Space') {
          editor.chain().focus().unsetAllMarks().run();
        } else if (mod && !event.shiftKey && !event.altKey && event.code === 'KeyQ') {
          setPara(Object.fromEntries(PARAGRAPH_FORMAT_ATTRS.map((attr) => [attr, null])));
        } else if (mod && event.shiftKey && (event.code === 'Period' || event.code === 'Comma')) {
          const current = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
          const size = growFontSize(current.fontSizePt ?? 11, event.code === 'Period' ? 1 : -1);
          editor
            .chain()
            .focus()
            .setMark('characterFormat', { ...current, fontSizePt: size })
            .run();
        } else if (mod && event.code === 'KeyT') {
          setPara({ firstLineIndentCm: event.shiftKey ? null : -1.27 });
        } else if (mod && !event.shiftKey && ['Digit1', 'Digit2', 'Digit5'].includes(event.code)) {
          const multiple = event.code === 'Digit1' ? 1 : event.code === 'Digit2' ? 2 : 1.5;
          setPara({ lineSpacingMode: 'multiple', lineSpacingMultiple: multiple });
        } else if (mod && !event.shiftKey && event.code === 'Digit0') {
          setPara({ spaceBeforePt: paraAttrs().spaceBeforePt ? null : 12 });
        } else if (mod && event.shiftKey && event.code === 'KeyN') {
          editor
            .chain()
            .focus()
            .setParagraph()
            .updateAttributes('paragraph', { styleId: 'normal' })
            .run();
        } else if (mod && event.altKey && ['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
          const level = Number(event.code.slice(5)) as 1 | 2 | 3;
          editor
            .chain()
            .focus()
            .setHeading({ level })
            .updateAttributes('heading', { styleId: `heading-${level}` })
            .run();
        } else if (mod && event.shiftKey && event.code === 'KeyL') {
          editor.chain().focus().toggleBulletList().run();
        } else if (event.code === 'F5' && !mod && !event.shiftKey) {
          setFindMode('goto');
        } else if (event.code === 'F5' && event.shiftKey) {
          const positions = lastEditPositionsRef.current;
          if (positions.length > 0) {
            const index = lastEditCycleRef.current % positions.length;
            lastEditCycleRef.current += 1;
            const pos = Math.min(positions[index] ?? 1, editor.state.doc.content.size);
            editor.chain().focus().setTextSelection(pos).run();
          }
        } else if (event.code === 'F4' && event.shiftKey) {
          setFindMode('find');
        } else if (mod && event.shiftKey && event.code === 'Enter') {
          setPara({ columnBreakBefore: true });
        } else if (event.altKey && event.shiftKey && event.code === 'KeyD') {
          insertField(
            'DATE',
            new Date().toLocaleDateString(getAccountLocale().locale, {
              timeZone: getAccountLocale().timeZone,
            }),
          );
        } else if (event.altKey && event.shiftKey && event.code === 'KeyT') {
          insertField(
            'TIME',
            new Date().toLocaleTimeString(getAccountLocale().locale, {
              timeZone: getAccountLocale().timeZone,
            }),
          );
        } else if (event.altKey && event.shiftKey && event.code === 'KeyP') {
          insertField('PAGE', '1');
        } else if (mod && event.altKey && event.code === 'KeyF') {
          insertField('FOOTNOTE', '');
        } else if (mod && event.altKey && event.code === 'KeyD') {
          insertField('ENDNOTE', '');
        } else if (event.altKey && event.shiftKey && event.code === 'KeyX') {
          const selected = editor.state.doc.textBetween(
            editor.state.selection.from,
            editor.state.selection.to,
            ' ',
          );
          insertField(`XE "${selected || 'entry'}"`, '');
        } else if (event.altKey && event.shiftKey && event.code === 'KeyI') {
          insertField('TA', '');
        } else if (event.altKey && event.shiftKey && event.code === 'KeyO') {
          insertField('TC', '');
        } else if (event.altKey && !mod && event.code === 'Home' && editor.isActive('table')) {
          editor.chain().focus().goToPreviousCell().run();
        } else if (event.altKey && !mod && event.code === 'End' && editor.isActive('table')) {
          editor.chain().focus().goToNextCell().run();
        } else if (
          event.altKey &&
          event.shiftKey &&
          (event.code === 'ArrowLeft' || event.code === 'ArrowRight')
        ) {
          const current = [1, 2, 3, 4, 5, 6].find((level) => editor.isActive('heading', { level }));
          if (current) {
            const next = Math.min(
              6,
              Math.max(1, current + (event.code === 'ArrowRight' ? 1 : -1)),
            ) as 1 | 2 | 3 | 4 | 5 | 6;
            editor
              .chain()
              .focus()
              .setHeading({ level: next })
              .updateAttributes('heading', { styleId: `heading-${next}` })
              .run();
          }
        } else if (mod && event.altKey && event.code === 'KeyP') {
          setViewSettings((v) => ({ ...v, mode: 'print' }));
        } else if (mod && event.altKey && event.code === 'KeyO') {
          setViewSettings((v) => ({ ...v, mode: 'outline' }));
        } else if (mod && event.altKey && event.code === 'KeyN') {
          setViewSettings((v) => ({ ...v, mode: 'draft' }));
        } else if (mod && event.altKey && event.code === 'KeyR') {
          setViewSettings((v) => ({ ...v, rulers: !v.rulers }));
        } else if (mod && event.shiftKey && event.code === 'Space') {
          insertText('\u00A0');
        } else if (mod && event.shiftKey && event.code === 'Minus') {
          insertText('\u2011');
        } else if (mod && event.altKey && event.code === 'Minus') {
          insertText('\u2014');
        } else if (mod && !event.shiftKey && !event.altKey && event.code === 'Minus') {
          insertText('\u00AD');
        } else {
          handled = false;
        }
        if (handled) {
          event.preventDefault();
          return;
        }
      }
      // Word Ctrl+F / Ctrl+H / Ctrl+G open the find bar in that mode.
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey) {
        const mode =
          event.code === 'KeyF'
            ? 'find'
            : event.code === 'KeyH'
              ? 'replace'
              : event.code === 'KeyG'
                ? 'goto'
                : null;
        if (mode) {
          event.preventDefault();
          setFindMode(mode);
        }
      }
    };
    dom.addEventListener('keydown', onKeyDown);
    return () => dom.removeEventListener('keydown', onKeyDown);
  }, [
    editor,
    toggleShowMarks,
    userAutoTextRef,
    setFindMode,
    setLinksTab,
    setReviewTab,
    setSymbolsTab,
    setFieldsSettings,
    setViewSettings,
    setFieldsOpen,
    setEditorPaneOpen,
    rectRangesRef,
    lastEditRef,
    lastEditCycleRef,
    fieldsSettingsRef,
    lastEditPositionsRef,
    extendRef,
  ]);
  return { applyChangeCase, toggleShowMarks };
}
