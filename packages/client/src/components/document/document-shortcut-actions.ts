import { TextSelection } from '@tiptap/pm/state';
import type { Editor } from '@tiptap/react';
import {
  navigateField,
  unlinkSelectedField,
  updateAllEditorFields,
} from '@/components/document/DocumentFieldsBar';
import { insertPageBreak } from '@/components/document/DocumentInsertBar';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { getAccountLocale } from '@/lib/date-time/get-account-locale';
import { adjacentBrowseTarget } from '@/lib/document/adjacent-browse-target';
import { browseTargets } from '@/lib/document/browse-targets';
import { growFontSize } from '@/lib/document/grow-font-size';
import { hangingIndentAfter } from '@/lib/document/hanging-indent-after';
import { lineSpacingForSlug } from '@/lib/document/line-spacing-for-slug';
import { normalizeCharacterFormat } from '@/lib/document/normalize-character-format';
import { normalizeParagraphFormat } from '@/lib/document/normalize-paragraph-format';
import type { ViewMode, ViewSettings } from '@/lib/document/view';
import { wordBoundaryOffset } from '@/lib/document/word-boundary-offset';
import { getSettingsValues } from '@/lib/get-settings-values';
import { runCommandById } from '@/lib/run-command-by-id';
import { runToolbarAction } from '@/lib/run-toolbar-action';
import { updateSettingsValues } from '@/lib/update-settings-values';

/** Host callbacks the shortcut dispatch needs from WysiwygEditor state. */
export interface ShortcutActionContext {
  editor: Editor;
  panelId: string;
  openPrint: () => void;
  openFind: (mode: 'find' | 'replace' | 'goto') => void;
  findNext: () => void;
  openHyperlink: () => void;
  openFields: () => void;
  openReview: (tab: 'comments' | 'tracking' | 'thesaurus') => void;
  openEditorPane: () => void;
  openEditing: () => void;
  openShortcuts: () => void;
  applyParagraphStyle: (styleId: string) => void;
  repeatLast: () => void;
  extendSelection: (shrink: boolean) => void;
  lastEditLocation: () => void;
  toggleKeytips: () => void;
  viewSettings: ViewSettings;
  setViewSettings: (patch: Partial<ViewSettings>) => void;
}

const TRACK_CHANGES_KEY = 'dockflow-document-track-changes';

/** Direct paragraph-format attrs Ctrl+Q clears (styleId survives). */
const CLEARABLE_PARA_ATTRS = [
  'lineSpacingMode',
  'lineSpacingMultiple',
  'lineSpacingPt',
  'spaceBeforePt',
  'spaceAfterPt',
  'indentLevel',
  'shadingColor',
  'borderPreset',
  'borderColor',
  'borderWidthPt',
  'borderStyle',
  'indentLeftCm',
  'indentRightCm',
  'firstLineIndentCm',
  'keepWithNext',
  'keepLines',
  'widowControl',
  'pageBreakBefore',
  'columnBreakBefore',
  'outlineLevel',
  'dontHyphenate',
  'suppressLineNumbers',
  'textDirection',
  'distributedAlign',
  'lineBreakRules',
  'hangingPunctuation',
  'allowLatinWrap',
  'tabStops',
  'coverField',
  'coverTemplate',
  'dropCapMode',
  'dropCapLines',
  'dropCapDistanceCm',
  'dropCapFont',
];

function paraType(editor: Editor): 'heading' | 'paragraph' {
  return editor.isActive('heading') ? 'heading' : 'paragraph';
}

function setPara(editor: Editor, attrs: Record<string, unknown>) {
  editor.chain().focus().updateAttributes(paraType(editor), attrs).run();
}

function paraFormat(editor: Editor) {
  return normalizeParagraphFormat(editor.getAttributes(paraType(editor)));
}

function setChar(editor: Editor, patch: Record<string, unknown>) {
  const current = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
  editor
    .chain()
    .focus()
    .setMark('characterFormat', { ...current, ...patch })
    .run();
}

function insertField(editor: Editor, instruction: string, result: string) {
  editor
    .chain()
    .focus()
    .insertContent({ type: 'field', attrs: { instruction, result, locked: false } })
    .run();
}

function insertText(editor: Editor, text: string) {
  editor.chain().focus().insertContent(text).run();
}

/** Underline only the non-space runs of the selection (Ctrl+Shift+W). */
function underlineWordsOnly(editor: Editor) {
  const { from, to } = editor.state.selection;
  const underline = editor.state.schema.marks.underline;
  if (!underline || from === to) {
    editor.chain().focus().toggleUnderline().run();
    return;
  }
  let tr = editor.state.tr.removeMark(from, to, underline);
  editor.state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText || !node.text) return true;
    for (const match of node.text.matchAll(/\S+/g)) {
      const start = Math.max(from, pos + (match.index ?? 0));
      const end = Math.min(to, pos + (match.index ?? 0) + match[0].length);
      if (start < end) tr = tr.addMark(start, end, underline.create());
    }
    return true;
  });
  editor.view.dispatch(tr);
  editor.commands.focus();
}

function moveSelection(editor: Editor, target: number, extend: boolean) {
  const size = editor.state.doc.content.size;
  const clamped = Math.min(Math.max(target, 0), size);
  const { anchor } = editor.state.selection;
  const selection = extend
    ? TextSelection.create(editor.state.doc, anchor, clamped)
    : TextSelection.near(editor.state.doc.resolve(clamped));
  editor.view.dispatch(editor.state.tr.setSelection(selection).scrollIntoView());
  editor.commands.focus();
}

function wordTarget(editor: Editor, direction: 1 | -1): number {
  const { $from, from, to } = editor.state.selection;
  const base = direction === 1 ? to : from;
  const parent = $from.parent;
  const text = parent.textBetween(0, parent.content.size, undefined, '￼');
  const offset = wordBoundaryOffset(text, base - $from.start(), direction);
  return $from.start() + offset;
}

function blockIndexAt(editor: Editor): number {
  const { from } = editor.state.selection;
  let index = 0;
  let current = 0;
  editor.state.doc.forEach((node, offset) => {
    if (offset <= from) current = index;
    index += 1;
    void node;
  });
  return current;
}

function jumpToBlock(editor: Editor, index: number) {
  let target: number | null = null;
  let current = 0;
  editor.state.doc.forEach((_node, offset) => {
    if (current === index) target = offset;
    current += 1;
  });
  if (target !== null) moveSelection(editor, target + 1, false);
}

/** Swap the current top-level block with its neighbour (outline move). */
function moveBlock(editor: Editor, direction: 1 | -1) {
  const doc = editor.getJSON() as { content?: unknown[] };
  const blocks = [...(doc.content ?? [])];
  const index = blockIndexAt(editor);
  const other = index + direction;
  if (!blocks[index] || !blocks[other]) return;
  [blocks[index], blocks[other]] = [blocks[other], blocks[index]];
  editor.commands.setContent({ ...doc, content: blocks } as never);
  jumpToBlock(editor, other);
}

interface CellRef {
  pos: number;
  row: number;
  col: number;
}

function tableCells(editor: Editor): CellRef[] {
  const cells: CellRef[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'table') {
      node.forEach((row, rowOffset, rowIndex) => {
        row.forEach((_cell, cellOffset, colIndex) => {
          cells.push({ pos: pos + 1 + rowOffset + 1 + cellOffset, row: rowIndex, col: colIndex });
        });
      });
      return false;
    }
    return true;
  });
  return cells;
}

function currentCell(editor: Editor): CellRef | null {
  const { from } = editor.state.selection;
  const cells = tableCells(editor);
  return [...cells].reverse().find((cell) => cell.pos <= from) ?? cells[0] ?? null;
}

function goToCell(editor: Editor, cell: CellRef | undefined) {
  if (cell) moveSelection(editor, cell.pos + 2, false);
}

/** Swap table rows in the document JSON (Alt+Shift+Up/Down in a table). */
function moveTableRow(editor: Editor, direction: 1 | -1) {
  const cell = currentCell(editor);
  if (!cell) return;
  const doc = editor.getJSON() as {
    content?: Array<{ type?: string; content?: unknown[] }>;
  };
  const blocks = [...(doc.content ?? [])];
  const tableIndex = blocks.findIndex((block) => block.type === 'table');
  const table = blocks[tableIndex];
  if (!table?.content) return;
  const rows = [...table.content];
  const other = cell.row + direction;
  if (!rows[cell.row] || !rows[other]) return;
  [rows[cell.row], rows[other]] = [rows[other], rows[cell.row]];
  blocks[tableIndex] = { ...table, content: rows };
  editor.commands.setContent({ ...doc, content: blocks } as never);
  const moved = tableCells(editor).find(
    (candidate) => candidate.row === other && candidate.col === cell.col,
  );
  goToCell(editor, moved);
}

function cyclePane(editor: Editor) {
  const root = editor.view.dom.closest('[data-panel-id], section, main') ?? document.body;
  const focusables = [
    ...root.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select, [contenteditable="true"], [tabindex]:not([tabindex="-1"])',
    ),
  ].filter((element) => element.offsetParent !== null);
  if (!focusables.length) return;
  const index = focusables.indexOf(document.activeElement as HTMLElement);
  focusables[(index + 1) % focusables.length]?.focus();
}

/** Run one catalogue command by slug. Returns false for unknown slugs. */
export function runDocumentShortcut(slug: string, ctx: ShortcutActionContext): boolean {
  const { editor } = ctx;
  const chain = () => editor.chain().focus();
  const spacing = lineSpacingForSlug(slug);
  if (spacing !== null) {
    setPara(editor, {
      lineSpacingMode: 'multiple',
      lineSpacingMultiple: spacing,
      lineSpacingPt: null,
    });
    return true;
  }
  switch (slug) {
    // File
    case 'file-new':
      runToolbarAction(ctx.panelId, 'document.new');
      return true;
    case 'file-open':
    case 'file-open-dialog':
      runToolbarAction(ctx.panelId, 'document.open');
      return true;
    case 'file-save':
      runToolbarAction(ctx.panelId, 'file.save');
      return true;
    case 'file-save-as':
      runToolbarAction(ctx.panelId, 'document.save-as');
      return true;
    case 'file-print':
      ctx.openPrint();
      return true;
    case 'file-close':
    case 'app-close':
      runCommandById('window.close-panel');
      return true;
    // Editing
    case 'cut': {
      const { from, to } = editor.state.selection;
      void navigator.clipboard
        ?.writeText(editor.state.doc.textBetween(from, to, '\n'))
        .catch((error) => {
          reportCaughtError('copy cut document selection to clipboard', error);
        });
      chain().deleteSelection().run();
      return true;
    }
    case 'copy': {
      const { from, to } = editor.state.selection;
      void navigator.clipboard
        ?.writeText(editor.state.doc.textBetween(from, to, '\n'))
        .catch((error) => {
          reportCaughtError('copy document selection to clipboard', error);
        });
      return true;
    }
    case 'paste':
      void navigator.clipboard
        ?.readText()
        .then((text) => {
          if (text) insertText(editor, text);
        })
        .catch((error) => {
          reportCaughtError('paste into document', error);
        });
      return true;
    case 'undo':
      chain().undo().run();
      return true;
    case 'redo':
      chain().redo().run();
      return true;
    case 'repeat':
      ctx.repeatLast();
      return true;
    case 'select-all':
      chain().selectAll().run();
      return true;
    case 'find':
      ctx.openFind('find');
      return true;
    case 'replace':
      ctx.openFind('replace');
      return true;
    case 'go-to':
    case 'go-to-dialog':
      ctx.openFind('goto');
      return true;
    case 'find-next':
      ctx.findNext();
      return true;
    // Formatting
    case 'bold':
      chain().toggleBold().run();
      return true;
    case 'italic':
      chain().toggleItalic().run();
      return true;
    case 'underline':
      chain().toggleUnderline().run();
      return true;
    case 'underline-words':
      underlineWordsOnly(editor);
      return true;
    case 'underline-double': {
      const current = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
      setChar(editor, {
        underlineStyle: current.underlineStyle === 'double' ? null : 'double',
      });
      return true;
    }
    case 'small-caps':
      chain().toggleMark('smallCaps').run();
      return true;
    case 'all-caps':
      chain().toggleMark('allCaps').run();
      return true;
    case 'hidden-text':
      chain().toggleMark('hiddenText').run();
      return true;
    case 'subscript':
      chain().toggleMark('subscript').run();
      return true;
    case 'superscript':
      chain().toggleMark('superscript').run();
      return true;
    case 'clear-char-format':
      chain().unsetAllMarks().run();
      return true;
    case 'clear-para-format': {
      const cleared = Object.fromEntries(CLEARABLE_PARA_ATTRS.map((attr) => [attr, null]));
      setPara(editor, { ...cleared, textAlign: null });
      return true;
    }
    case 'grow-font':
    case 'grow-font-1pt':
    case 'shrink-font':
    case 'shrink-font-1pt': {
      const direction = slug.startsWith('grow') ? 1 : -1;
      const current = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
      const base = current.fontSizePt ?? 11;
      setChar(editor, {
        fontSizePt: slug.endsWith('1pt')
          ? Math.min(1638, Math.max(1, base + direction))
          : growFontSize(base, direction as 1 | -1),
      });
      return true;
    }
    // Paragraph
    case 'align-left':
      chain().setTextAlign('left').run();
      return true;
    case 'align-center':
      chain().setTextAlign('center').run();
      return true;
    case 'align-right':
      chain().setTextAlign('right').run();
      return true;
    case 'align-justify':
      chain().setTextAlign('justify').run();
      return true;
    case 'indent-increase':
    case 'indent-decrease': {
      const current = paraFormat(editor).indentLevel ?? 0;
      const next = Math.min(10, Math.max(0, current + (slug === 'indent-increase' ? 1 : -1)));
      setPara(editor, { indentLevel: next === 0 ? null : next });
      return true;
    }
    case 'hanging-indent':
    case 'hanging-indent-remove':
      setPara(editor, {
        firstLineIndentCm: hangingIndentAfter(
          paraFormat(editor).firstLineIndentCm,
          slug === 'hanging-indent-remove',
        ),
      });
      return true;
    case 'space-before-toggle':
      setPara(editor, { spaceBeforePt: paraFormat(editor).spaceBeforePt ? null : 12 });
      return true;
    // Styles
    case 'style-normal':
      ctx.applyParagraphStyle('normal');
      return true;
    case 'style-heading-1':
      ctx.applyParagraphStyle('heading-1');
      return true;
    case 'style-heading-2':
      ctx.applyParagraphStyle('heading-2');
      return true;
    case 'style-heading-3':
      ctx.applyParagraphStyle('heading-3');
      return true;
    case 'style-list-bullet':
      chain().toggleBulletList().run();
      return true;
    // Navigation / selection (rebound dispatch; defaults stay native)
    case 'move-left':
    case 'select-left':
      moveSelection(editor, editor.state.selection.from - 1, slug.startsWith('select'));
      return true;
    case 'move-right':
    case 'select-right':
      moveSelection(editor, editor.state.selection.to + 1, slug.startsWith('select'));
      return true;
    case 'move-up':
    case 'select-up':
      moveSelection(editor, editor.state.selection.from - 80, slug.startsWith('select'));
      return true;
    case 'move-down':
    case 'select-down':
      moveSelection(editor, editor.state.selection.to + 80, slug.startsWith('select'));
      return true;
    case 'move-word-left':
    case 'select-word-left':
      moveSelection(editor, wordTarget(editor, -1), slug.startsWith('select'));
      return true;
    case 'move-word-right':
    case 'select-word-right':
      moveSelection(editor, wordTarget(editor, 1), slug.startsWith('select'));
      return true;
    case 'move-para-up':
      jumpToBlock(editor, Math.max(0, blockIndexAt(editor) - 1));
      return true;
    case 'move-para-down':
      jumpToBlock(editor, blockIndexAt(editor) + 1);
      return true;
    case 'line-start':
    case 'select-line-start':
      moveSelection(editor, editor.state.selection.$from.start(), slug.startsWith('select'));
      return true;
    case 'line-end':
    case 'select-line-end':
      moveSelection(editor, editor.state.selection.$from.end(), slug.startsWith('select'));
      return true;
    case 'doc-start':
      moveSelection(editor, 1, false);
      return true;
    case 'doc-end':
      moveSelection(editor, editor.state.doc.content.size - 1, false);
      return true;
    case 'page-up':
      editor.view.dom.scrollBy({ top: -editor.view.dom.clientHeight });
      moveSelection(editor, editor.state.selection.from - 1500, false);
      return true;
    case 'page-down':
      editor.view.dom.scrollBy({ top: editor.view.dom.clientHeight });
      moveSelection(editor, editor.state.selection.to + 1500, false);
      return true;
    case 'browse-prev':
    case 'browse-next': {
      const targets = browseTargets(editor.getJSON(), ctx.viewSettings.browseKind);
      const target = adjacentBrowseTarget(
        targets,
        blockIndexAt(editor),
        slug === 'browse-next' ? 1 : -1,
      );
      if (target !== null) jumpToBlock(editor, target);
      return true;
    }
    case 'last-edit':
      ctx.lastEditLocation();
      return true;
    case 'extend-selection':
      ctx.extendSelection(false);
      return true;
    case 'shrink-selection':
      ctx.extendSelection(true);
      return true;
    case 'rect-selection':
      ctx.openEditing();
      return true;
    // Insert
    case 'page-break':
      insertPageBreak(editor);
      return true;
    case 'column-break':
      chain().splitBlock().updateAttributes(paraType(editor), { columnBreakBefore: true }).run();
      return true;
    case 'field-date':
      insertField(
        editor,
        'DATE',
        new Date().toLocaleDateString(getAccountLocale().locale, {
          timeZone: getAccountLocale().timeZone,
        }),
      );
      return true;
    case 'field-time':
      insertField(
        editor,
        'TIME',
        new Date().toLocaleTimeString(getAccountLocale().locale, {
          timeZone: getAccountLocale().timeZone,
        }),
      );
      return true;
    case 'field-page':
      insertField(editor, 'PAGE', '1');
      return true;
    case 'hyperlink':
      ctx.openHyperlink();
      return true;
    case 'comment':
      ctx.openReview('comments');
      return true;
    case 'footnote':
    case 'endnote':
      chain()
        .insertContent({
          type: 'footnoteReference',
          attrs: {
            id: `note-${Date.now()}`,
            kind: slug,
            text: '',
          },
        })
        .run();
      return true;
    case 'index-entry': {
      const { from, to } = editor.state.selection;
      chain()
        .insertContent({
          type: 'indexMark',
          attrs: { main: editor.state.doc.textBetween(from, to, ' ') || 'Entry' },
        })
        .run();
      return true;
    }
    case 'toa-entry': {
      const { from, to } = editor.state.selection;
      const text = editor.state.doc.textBetween(from, to, ' ') || 'Citation';
      chain()
        .insertContent({
          type: 'authorityMark',
          attrs: { category: 'Cases', longCitation: text, shortCitation: text },
        })
        .run();
      return true;
    }
    case 'toc-entry': {
      const { from, to } = editor.state.selection;
      chain()
        .insertContent({
          type: 'tocEntryMark',
          attrs: { text: editor.state.doc.textBetween(from, to, ' ') || 'Heading', level: 1 },
        })
        .run();
      return true;
    }
    // Fields
    case 'field-insert':
      ctx.openFields();
      return true;
    case 'field-update':
      updateAllEditorFields(editor);
      return true;
    case 'field-toggle-code':
    case 'field-all-codes':
      editor.view.dom.classList.toggle('field-codes');
      return true;
    case 'field-unlink':
      unlinkSelectedField(editor);
      return true;
    case 'field-next':
      navigateField(editor, 1);
      return true;
    case 'field-prev':
      navigateField(editor, -1);
      return true;
    // Tables
    case 'table-next-cell':
      chain().goToNextCell().run();
      return true;
    case 'table-prev-cell':
      chain().goToPreviousCell().run();
      return true;
    case 'table-row-start':
    case 'table-row-end':
    case 'table-col-start':
    case 'table-col-end': {
      const cell = currentCell(editor);
      if (!cell) return true;
      const cells = tableCells(editor);
      const inRow = cells.filter((candidate) => candidate.row === cell.row);
      const inCol = cells.filter((candidate) => candidate.col === cell.col);
      goToCell(
        editor,
        slug === 'table-row-start'
          ? inRow[0]
          : slug === 'table-row-end'
            ? inRow[inRow.length - 1]
            : slug === 'table-col-start'
              ? inCol[0]
              : inCol[inCol.length - 1],
      );
      return true;
    }
    case 'table-row-up':
      moveTableRow(editor, -1);
      return true;
    case 'table-row-down':
      moveTableRow(editor, 1);
      return true;
    // Outline
    case 'outline-promote':
    case 'outline-demote': {
      const level = Number(editor.getAttributes('heading').level ?? 0);
      if (editor.isActive('heading') && level > 0) {
        const next = Math.min(6, Math.max(1, level + (slug === 'outline-promote' ? -1 : 1)));
        ctx.applyParagraphStyle(`heading-${next}`);
      } else if (slug === 'outline-demote') {
        ctx.applyParagraphStyle('heading-1');
      }
      return true;
    }
    case 'outline-move-up':
      moveBlock(editor, -1);
      return true;
    case 'outline-move-down':
      moveBlock(editor, 1);
      return true;
    case 'outline-expand':
      ctx.setViewSettings({
        mode: 'outline',
        outlineShowLevels: Math.min(9, ctx.viewSettings.outlineShowLevels + 1),
      });
      return true;
    case 'outline-collapse':
      ctx.setViewSettings({
        mode: 'outline',
        outlineShowLevels: Math.max(1, ctx.viewSettings.outlineShowLevels - 1),
      });
      return true;
    case 'outline-show-all':
      ctx.setViewSettings({ mode: 'outline', outlineShowLevels: 9 });
      return true;
    // Review
    case 'spelling':
      ctx.openEditorPane();
      return true;
    case 'thesaurus':
      ctx.openReview('thesaurus');
      return true;
    case 'track-changes': {
      const on = readScopedMirror(TRACK_CHANGES_KEY) !== '1';
      writeScopedMirror(TRACK_CHANGES_KEY, on ? '1' : '0');
      ctx.openReview('tracking');
      return true;
    }
    // View
    case 'view-print-layout':
    case 'view-outline':
    case 'view-draft': {
      const mode: ViewMode =
        slug === 'view-print-layout' ? 'print' : slug === 'view-outline' ? 'outline' : 'draft';
      ctx.setViewSettings({ mode });
      return true;
    }
    case 'view-ruler':
      ctx.setViewSettings({ rulers: !ctx.viewSettings.rulers });
      return true;
    // Ribbon
    case 'ribbon-keytips':
      ctx.toggleKeytips();
      return true;
    case 'pane-cycle':
      cyclePane(editor);
      return true;
    case 'ribbon-collapse': {
      const current = getSettingsValues()['general.panelToolbar'];
      updateSettingsValues({
        'general.panelToolbar': current === 'never' ? 'auto' : 'never',
      });
      return true;
    }
    case 'shortcuts-dialog':
      ctx.openShortcuts();
      return true;
    // Symbols
    case 'nbsp':
      insertText(editor, '\u00a0');
      return true;
    case 'nbhyphen':
      insertText(editor, '\u2011');
      return true;
    case 'optional-hyphen':
      insertText(editor, '\u00ad');
      return true;
    case 'em-dash':
      insertText(editor, '\u2014');
      return true;
    case 'en-dash':
      insertText(editor, '\u2013');
      return true;
    default:
      return false;
  }
}
