import { sortIndices } from '../../functions/sort-indices';
/** Extracted from WysiwygEditor (ratchet split); behaviour unchanged. */

import { bindingFromEvent, getBindingOverrides, registerCommand } from '@dockflow/lib/keybindings';
import type { Node as PMNode } from '@tiptap/pm/model';
import { TextSelection } from '@tiptap/pm/state';
import type { Editor } from '@tiptap/react';
import { useCallback, useEffect, useRef } from 'react';
import { normalizeCharacterFormat } from '../../functions/character-format';
import {
  DOCUMENT_SHORTCUTS,
  effectiveBinding,
  keytipsFor,
  lastEditCycleTarget,
  matchShortcut,
  mergedShortcutOverrides,
  SHORTCUT_CATEGORIES,
  shortcutById,
} from '../../functions/keyboard-shortcuts';
import type { SortDirection, SortKeyType } from '../../functions/sort-paragraphs';
import { linkedStyleForSelection } from '../../functions/style-sets/linked-style-for-selection';
import { nextStyleId } from '../../functions/style-sets/next-style-id';
import {
  type CapturedFormatting,
  documentStyle,
  headingStyleId,
  normalizeStyleId,
  type styleCatalogue,
  styleShortcutMatches,
} from '../../functions/styles';
import type { ViewSettings } from '../../functions/view';
import type { DocumentFindMode } from './DocumentFindBar';
import type { LayoutTab } from './DocumentLayoutBar';
import type { DocumentLinksTab } from './DocumentLinksBar';
import type { DocumentSymbolsTab } from './DocumentSymbolsBar';
import { runDocumentShortcut } from './document-shortcut-actions';
import { findInEditor, PARAGRAPH_FORMAT_ATTRS, styleInstancesKey } from './wysiwyg-extensions';

interface UseWysiwygStyleActionsOptions {
  panelId: string;
  catalogueRef: import('react').RefObject<ReturnType<typeof styleCatalogue>>;
  revealRef: import('react').RefObject<() => void>;
  editor: Editor | null;
  setFindMode: import('react').Dispatch<import('react').SetStateAction<DocumentFindMode | null>>;
  setEditingOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  setEditorPaneOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  setReviewTab: import('react').Dispatch<
    import('react').SetStateAction<'comments' | 'tracking' | 'thesaurus' | 'word-count' | null>
  >;
  setInsertOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  setFieldsOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  setViewOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  setPrintOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  setShortcutsOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  keytipsOpen: boolean;
  setKeytipsOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  viewSettings: ViewSettings;
  setViewSettings: import('react').Dispatch<import('react').SetStateAction<ViewSettings>>;
  setLinksTab: import('react').Dispatch<import('react').SetStateAction<DocumentLinksTab | null>>;
  setSymbolsTab: import('react').Dispatch<
    import('react').SetStateAction<DocumentSymbolsTab | null>
  >;
  setLayoutTab: import('react').Dispatch<import('react').SetStateAction<LayoutTab | null>>;
  sortHeaderRow: boolean;
  setToolBar: import('react').Dispatch<
    import('react').SetStateAction<
      'highlight' | 'colour' | 'table' | 'zoom' | 'font' | 'character-layout' | 'picture' | null
    >
  >;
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

export function useWysiwygStyleActions({
  panelId,
  catalogueRef,
  revealRef,
  editor,
  setFindMode,
  setEditingOpen,
  setEditorPaneOpen,
  setReviewTab,
  setInsertOpen,
  setFieldsOpen,
  setViewOpen,
  setPrintOpen,
  setShortcutsOpen,
  keytipsOpen,
  setKeytipsOpen,
  viewSettings,
  setViewSettings,
  setLinksTab,
  setSymbolsTab,
  setLayoutTab,
  sortHeaderRow,
  setToolBar,
  styleActionsRef,
}: UseWysiwygStyleActionsOptions) {
  // Word Styles: apply a named paragraph/character style. The style
  // id is stored on the node/mark; direct formatting stays layered on
  // top (Word cascade), nothing is baked in.
  const currentParagraphStyleId = useCallback((): string => {
    if (!editor) return 'normal';
    const headingLevel = [1, 2, 3, 4, 5, 6].find((level) => editor.isActive('heading', { level }));
    if (headingLevel) return headingStyleId(headingLevel);
    return (
      normalizeStyleId(
        editor.getAttributes('paragraph').styleId,
        'paragraph',
        catalogueRef.current,
      ) ?? 'normal'
    );
  }, [editor, catalogueRef]);

  const applyParagraphStyle = useCallback(
    (styleId: string) => {
      if (!editor) return;
      const style = documentStyle(styleId, catalogueRef.current);
      if (style?.kind !== 'paragraph') return;
      // Linked styles: a partial selection takes the character twin.
      const { selection } = editor.state;
      const parentText = selection.$from.parent.textContent;
      const coversParagraph = selection.empty || selection.to - selection.from >= parentText.length;
      const effective = linkedStyleForSelection(style, coversParagraph, catalogueRef.current);
      if (effective.kind === 'character') {
        editor.chain().focus().setMark('characterStyle', { styleId: effective.id }).run();
        return;
      }
      const chain = editor.chain().focus();
      if (editor.isActive('blockquote')) chain.lift('blockquote');
      const headingLevel = /^heading-([1-9])$/.exec(styleId);
      if (headingLevel && Number(headingLevel[1]) <= 6) {
        const level = Number(headingLevel[1]) as 1;
        chain.setHeading({ level }).updateAttributes('heading', { styleId });
      } else {
        // Heading 7-9 (and every other paragraph style) live on a
        // paragraph node carrying the style id + outline level.
        chain.setParagraph().updateAttributes('paragraph', { styleId });
      }
      chain.run();
    },
    [editor, catalogueRef],
  );

  const applyCharacterStyle = useCallback(
    (styleId: string | null) => {
      if (!editor) return;
      const chain = editor.chain().focus();
      if (styleId === null) chain.unsetMark('characterStyle');
      else if (normalizeStyleId(styleId, 'character', catalogueRef.current)) {
        chain.setMark('characterStyle', { styleId });
      }
      chain.run();
    },
    [editor, catalogueRef],
  );

  // Keyboard shortcuts (§19): catalogue commands register in the shell
  // keybinding registry (Settings rebinds them); dispatch is a
  // capture-phase listener here so Tiptap keymaps/shell commands never
  // double-fire, merging settings overrides with the template layer.
  const editPositionsRef = useRef<number[]>([]);
  const lastEditIndexRef = useRef(-1);
  const suppressShortcutRef = useRef(false);
  const keytipsOpenRef = useRef(false);
  keytipsOpenRef.current = keytipsOpen;
  useEffect(() => {
    if (!editor) return;
    const onUpdate = () => {
      const pos = editor.state.selection.from;
      const positions = editPositionsRef.current;
      if (positions[positions.length - 1] !== pos) {
        positions.push(pos);
        if (positions.length > 12) positions.splice(0, positions.length - 12);
      }
    };
    editor.on('update', onUpdate);
    return () => {
      editor.off('update', onUpdate);
    };
  }, [editor]);
  const runShortcut = useCallback(
    (slug: string) => {
      if (!editor) return;
      const synthetic = (code: string, shiftKey = false) => {
        suppressShortcutRef.current = true;
        editor.commands.focus();
        editor.view.dom.dispatchEvent(
          new KeyboardEvent('keydown', { code, shiftKey, bubbles: true }),
        );
        suppressShortcutRef.current = false;
      };
      runDocumentShortcut(slug, {
        editor,
        panelId,
        openPrint: () => setPrintOpen(true),
        openFind: (mode) => setFindMode(mode),
        findNext: () => {
          const { from, to } = editor.state.selection;
          const query = editor.state.doc.textBetween(from, to, ' ').trim();
          if (!query || !findInEditor(editor, query)) setFindMode('find');
        },
        openHyperlink: () => setLinksTab('hyperlink'),
        openFields: () => setFieldsOpen(true),
        openReview: (tab) => setReviewTab(tab),
        openEditorPane: () => setEditorPaneOpen(true),
        openEditing: () => setEditingOpen(true),
        openShortcuts: () => setShortcutsOpen(true),
        applyParagraphStyle,
        repeatLast: () => synthetic('F4'),
        extendSelection: (shrink) => synthetic('F8', shrink),
        lastEditLocation: () => {
          const target = lastEditCycleTarget(editPositionsRef.current, lastEditIndexRef.current);
          if (!target) return;
          lastEditIndexRef.current = target.index;
          const pos = Math.min(target.position, editor.state.doc.content.size);
          editor.chain().focus().setTextSelection(pos).scrollIntoView().run();
        },
        toggleKeytips: () => setKeytipsOpen((open) => !open),
        viewSettings,
        setViewSettings: (patch) => setViewSettings((current) => ({ ...current, ...patch })),
      });
    },
    [
      editor,
      panelId,
      applyParagraphStyle,
      viewSettings,
      setLinksTab,
      setEditorPaneOpen,
      setKeytipsOpen,
      setViewSettings,
      setReviewTab,
      setFieldsOpen,
      setShortcutsOpen,
      setFindMode,
      setPrintOpen,
      setEditingOpen,
    ],
  );
  const runShortcutRef = useRef(runShortcut);
  runShortcutRef.current = runShortcut;
  // Registry handlers for the whole catalogue (#1773): palette/omnibar
  // runs dispatch through the same editor action switch as the capture
  // keydown listener. The function gate keeps the global binding from
  // firing outside the focused editor (where the capture listener owns
  // the key and native rows keep browser/Tiptap behaviour at default).
  useEffect(() => {
    const disposers = DOCUMENT_SHORTCUTS.map((shortcut) =>
      registerCommand({
        id: shortcut.id,
        label: shortcut.labels.en,
        category: 'Document',
        defaultBinding: shortcut.binding,
        webBinding: shortcut.webBinding,
        allowInInput: true,
        when: () => editor?.isFocused ?? false,
        handler: () => runShortcutRef.current(shortcut.slug),
      }),
    );
    return () => {
      for (const dispose of disposers) dispose();
    };
  }, [editor]);
  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    const onKeyDown = (event: KeyboardEvent) => {
      if (suppressShortcutRef.current || event.defaultPrevented) return;
      const overrides = mergedShortcutOverrides(getBindingOverrides());
      if (
        keytipsOpenRef.current &&
        /^[a-z]$/i.test(event.key) &&
        !event.ctrlKey &&
        !event.metaKey
      ) {
        const tips = keytipsFor(SHORTCUT_CATEGORIES.map((category) => category));
        const index = tips.indexOf(event.key.toUpperCase());
        if (index >= 0) {
          event.preventDefault();
          event.stopPropagation();
          setKeytipsOpen(false);
          const category = SHORTCUT_CATEGORIES[index];
          if (category === 'file') setPrintOpen(true);
          else if (category === 'editing') setFindMode('find');
          else if (category === 'paragraph') setLayoutTab('paragraph');
          else if (category === 'styles') revealRef.current();
          else if (category === 'navigation') setFindMode('goto');
          else if (category === 'selection') setEditingOpen(true);
          else if (category === 'insert') setInsertOpen(true);
          else if (category === 'fields') setFieldsOpen(true);
          else if (category === 'tables') setToolBar('table');
          else if (category === 'outline')
            setViewSettings((current) => ({ ...current, mode: 'outline' }));
          else if (category === 'review') setReviewTab('comments');
          else if (category === 'view') setViewOpen(true);
          else if (category === 'symbols') setSymbolsTab('symbols');
          else setShortcutsOpen(true);
          return;
        }
      }
      if (event.key === 'Alt' && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
        const keytips = shortcutById('document.ribbon-keytips');
        if (keytips && effectiveBinding(keytips, overrides) === 'alt') {
          event.preventDefault();
          setKeytipsOpen((open) => !open);
        }
        return;
      }
      const binding = bindingFromEvent(event);
      if (!binding) return;
      const context = editor.isActive('table')
        ? 'tables'
        : viewSettings.mode === 'outline'
          ? 'outline'
          : 'document';
      const shortcut = matchShortcut(binding, overrides, context);
      if (!shortcut) return;
      // Native commands keep browser/Tiptap behaviour at the Word
      // default; a rebound binding dispatches through the catalogue.
      if (shortcut.native && binding === shortcut.binding) return;
      event.preventDefault();
      event.stopPropagation();
      runShortcutRef.current(shortcut.slug);
    };
    dom.addEventListener('keydown', onKeyDown, true);
    return () => dom.removeEventListener('keydown', onKeyDown, true);
  }, [
    editor,
    viewSettings.mode,
    setViewSettings,
    setKeytipsOpen,
    setReviewTab,
    setInsertOpen,
    setLayoutTab,
    setFindMode,
    setShortcutsOpen,
    setEditingOpen,
    setSymbolsTab,
    setFieldsOpen,
    setViewOpen,
    setToolBar,
    setPrintOpen,
    revealRef,
  ]);

  const captureFormatting = useCallback((): CapturedFormatting => {
    const empty: CapturedFormatting = {
      paragraphStyleId: 'normal',
      characterStyleId: null,
      textAlign: null,
      paragraph: {},
      character: {},
    };
    if (!editor) return empty;
    const type = editor.isActive('heading') ? 'heading' : 'paragraph';
    const attrs = editor.getAttributes(type) as Record<string, unknown>;
    const paragraph: Record<string, unknown> = {};
    for (const attr of PARAGRAPH_FORMAT_ATTRS) {
      if (attr !== 'styleId' && attrs[attr] !== null && attrs[attr] !== undefined) {
        paragraph[attr] = attrs[attr];
      }
    }
    const format = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
    const formatPartial = Object.fromEntries(
      Object.entries(format).filter(([, value]) => value !== null),
    );
    const colour = editor.getAttributes('textColour').color as string | undefined;
    return {
      paragraphStyleId: currentParagraphStyleId(),
      characterStyleId: normalizeStyleId(
        editor.getAttributes('characterStyle').styleId,
        'character',
        catalogueRef.current,
      ),
      textAlign: (attrs.textAlign as CapturedFormatting['textAlign']) ?? null,
      paragraph: paragraph as CapturedFormatting['paragraph'],
      character: {
        ...(editor.isActive('bold') ? { bold: true } : {}),
        ...(editor.isActive('italic') ? { italic: true } : {}),
        ...(editor.isActive('underline') ? { underline: true } : {}),
        ...(editor.isActive('allCaps') ? { allCaps: true } : {}),
        ...(editor.isActive('smallCaps') ? { smallCaps: true } : {}),
        ...(colour ? { color: colour } : {}),
        ...(Object.keys(formatPartial).length ? { format: formatPartial } : {}),
      },
    };
  }, [editor, currentParagraphStyleId, catalogueRef]);

  // Clear direct formatting keeps the style; clear style keeps the
  // direct formatting (§13 semantics, pure-engine equivalents in
  // lib/document/style-sets).
  const clearDirectFormatting = useCallback(() => {
    if (!editor) return;
    const type = editor.isActive('heading') ? 'heading' : 'paragraph';
    const cleared = Object.fromEntries(
      PARAGRAPH_FORMAT_ATTRS.filter((attr) => attr !== 'styleId' && attr !== 'styleSeparator').map(
        (attr) => [attr, null],
      ),
    );
    const chain = editor
      .chain()
      .focus()
      .updateAttributes(type, { ...cleared, textAlign: null });
    for (const mark of [
      'bold',
      'italic',
      'underline',
      'strike',
      'characterFormat',
      'textColour',
      'highlight',
      'allCaps',
      'smallCaps',
    ]) {
      chain.unsetMark(mark);
    }
    chain.run();
  }, [editor]);

  const clearStyleKeepingDirect = useCallback(() => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .setParagraph()
      .updateAttributes('paragraph', { styleId: 'normal' })
      .unsetMark('characterStyle')
      .run();
  }, [editor]);

  // Style separator: split at the cursor, hide the paragraph mark so
  // both styles share one visual line (Ctrl+Alt+Enter).
  const insertStyleSeparator = useCallback(() => {
    if (!editor) return;
    const { selection } = editor.state;
    if (!selection.empty) return;
    const parentPos = selection.$from.before(selection.$from.depth);
    editor.chain().focus().splitBlock().run();
    const previous = editor.state.doc.nodeAt(parentPos);
    if (previous) {
      editor.view.dispatch(
        editor.state.tr.setNodeMarkup(parentPos, undefined, {
          ...previous.attrs,
          styleSeparator: true,
        }),
      );
    }
    editor.commands.focus();
  }, [editor]);

  styleActionsRef.current = {
    applyParagraphStyle,
    applyCharacterStyle,
    clearDirectFormatting,
    clearStyleKeepingDirect,
    insertStyleSeparator,
    currentParagraphStyleId,
    captureFormatting,
  };

  // Clear style / Normal reset: back to Normal, paragraph direct
  // formatting and character style removed (character direct
  // formatting stays; Clear All Formatting removes that too).
  const clearStyle = useCallback(() => {
    if (!editor) return;
    const cleared = Object.fromEntries(PARAGRAPH_FORMAT_ATTRS.map((attr) => [attr, null]));
    editor
      .chain()
      .focus()
      .setParagraph()
      .updateAttributes('paragraph', { ...cleared, styleId: 'normal', textAlign: null })
      .unsetMark('characterStyle')
      .run();
  }, [editor]);

  // Select all instances of the current style: highlight every block
  // (or run, for a character style) carrying it and move to the first.
  const selectStyleInstances = useCallback(() => {
    if (!editor) return;
    const characterStyleId = normalizeStyleId(
      editor.getAttributes('characterStyle').styleId,
      'character',
      catalogueRef.current,
    );
    const ranges: Array<{ from: number; to: number }> = [];
    if (characterStyleId) {
      editor.state.doc.descendants((node, pos) => {
        if (!node.isText || !node.text) return true;
        const marked = node.marks.some(
          (mark) => mark.type.name === 'characterStyle' && mark.attrs.styleId === characterStyleId,
        );
        if (marked) ranges.push({ from: pos, to: pos + node.text.length });
        return false;
      });
    } else {
      const styleId = currentParagraphStyleId();
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === 'paragraph' || node.type.name === 'heading') {
          const nodeStyleId =
            node.type.name === 'heading'
              ? headingStyleId(Number(node.attrs.level ?? 1))
              : (normalizeStyleId(node.attrs.styleId, 'paragraph', catalogueRef.current) ??
                'normal');
          if (nodeStyleId === styleId && node.content.size > 0) {
            ranges.push({ from: pos + 1, to: pos + 1 + node.content.size });
          }
          return false;
        }
        return true;
      });
    }
    const firstRange = ranges[0];
    if (!firstRange) return;
    const tr = editor.state.tr
      .setMeta(styleInstancesKey, ranges)
      .setSelection(TextSelection.create(editor.state.doc, firstRange.from, firstRange.to));
    editor.view.dispatch(tr);
    editor.commands.focus();
  }, [editor, currentParagraphStyleId, catalogueRef]);

  // Word style shortcuts: Ctrl+Alt+1/2/3 headings, Ctrl+Shift+N
  // Normal; Enter applies the style-for-following-paragraph.
  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (event.shiftKey && event.key === 'F1') {
        event.preventDefault();
        revealRef.current();
        return;
      }
      for (const style of catalogueRef.current) {
        if (styleShortcutMatches(style.shortcut, event)) {
          event.preventDefault();
          if (style.kind === 'paragraph') applyParagraphStyle(style.id);
          else applyCharacterStyle(style.id);
          return;
        }
      }
      if (mod && event.altKey && ['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
        event.preventDefault();
        applyParagraphStyle(headingStyleId(Number(event.code.slice(-1))));
        return;
      }
      if (mod && event.altKey && event.key === 'Enter') {
        event.preventDefault();
        insertStyleSeparator();
        return;
      }
      if (mod && event.shiftKey && event.code === 'KeyN') {
        event.preventDefault();
        applyParagraphStyle('normal');
        return;
      }
      if (
        event.key === 'Enter' &&
        !mod &&
        !event.altKey &&
        !event.shiftKey &&
        editor.state.selection.empty &&
        !editor.isActive('bulletList') &&
        !editor.isActive('orderedList') &&
        !editor.isActive('taskList') &&
        !editor.isActive('table') &&
        !editor.isActive('codeBlock') &&
        !editor.isActive('blockquote')
      ) {
        const currentId = currentParagraphStyleId();
        const next = nextStyleId(currentId, catalogueRef.current);
        if (next !== currentId) {
          event.preventDefault();
          editor.chain().focus().splitBlock().run();
          applyParagraphStyle(next);
        }
      }
    };
    dom.addEventListener('keydown', onKeyDown);
    return () => dom.removeEventListener('keydown', onKeyDown);
  }, [
    editor,
    applyParagraphStyle,
    applyCharacterStyle,
    currentParagraphStyleId,
    insertStyleSeparator,
    catalogueRef,
    revealRef,
  ]);

  // Sort selected paragraphs (or the contiguous paragraph run at the
  // cursor), or table rows by their first cell when inside a table.
  const sortBlocks = useCallback(
    (type: SortKeyType, direction: SortDirection) => {
      if (!editor) return;
      const { doc, selection } = editor.state;
      const options = { type, direction, headerRow: sortHeaderRow };
      if (editor.isActive('table')) {
        const { $from } = selection;
        for (let depth = $from.depth; depth > 0; depth--) {
          const node = $from.node(depth);
          if (node.type.name !== 'table') continue;
          const rows = Array.from({ length: node.childCount }, (_, i) => node.child(i));
          if (rows.length < 2) return;
          const keys = rows.map((row) => row.firstChild?.textContent ?? '');
          const sorted = sortIndices(keys, options).flatMap((index) => {
            const row = rows[index];
            return row ? [row] : [];
          });
          const pos = $from.before(depth);
          editor.view.dispatch(
            editor.state.tr.replaceWith(
              pos,
              pos + node.nodeSize,
              node.type.create(node.attrs, sorted),
            ),
          );
          editor.commands.focus();
          return;
        }
        return;
      }
      type Block = { node: PMNode | null; pos: number };
      const blocks: Block[] = [];
      doc.forEach((node, pos) => {
        if (node.type.name === 'paragraph' || node.type.name === 'heading') {
          blocks.push({ node, pos });
        } else {
          blocks.push({ node: null, pos });
        }
      });
      const selected = blocks.filter(
        (block) =>
          block.node &&
          block.pos < selection.to &&
          block.pos + block.node.nodeSize > selection.from,
      );
      let run = selected;
      if (run.length < 2) {
        // Contiguous paragraph/heading run containing the cursor.
        const at = blocks.findIndex(
          (block) =>
            block.node &&
            selection.from >= block.pos &&
            selection.from <= block.pos + block.node.nodeSize,
        );
        if (at === -1) return;
        let start = at;
        let end = at;
        while (start > 0 && blocks[start - 1]?.node) start--;
        while (end < blocks.length - 1 && blocks[end + 1]?.node) end++;
        run = blocks.slice(start, end + 1);
      }
      const runBlocks = run.filter(
        (block): block is { node: PMNode; pos: number } => block.node !== null,
      );
      if (runBlocks.length < 2) return;
      const keys = runBlocks.map((block) => block.node.textContent);
      const sorted = sortIndices(keys, options).flatMap((index) => {
        const block = runBlocks[index];
        return block ? [block.node] : [];
      });
      const first = runBlocks[0];
      const last = runBlocks[runBlocks.length - 1];
      if (!first || !last) return;
      const from = first.pos;
      editor.view.dispatch(
        editor.state.tr.replaceWith(from, last.pos + last.node.nodeSize, sorted),
      );
      editor.commands.focus();
    },
    [editor, sortHeaderRow],
  );
  return {
    currentParagraphStyleId,
    applyParagraphStyle,
    applyCharacterStyle,
    runShortcut,
    clearDirectFormatting,
    clearStyleKeepingDirect,
    insertStyleSeparator,
    clearStyle,
    selectStyleInstances,
    sortBlocks,
  };
}
