/** Extracted from WysiwygEditor (ratchet split); behaviour unchanged. */

import { toolbarAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import { MessageSquareIcon, RedoIcon, UndoIcon } from 'lucide-animated';
import { FilePlus2, Table as TableIcon, ZoomIn } from 'lucide-react';
import type { DesignTab } from '@/components/document/DocumentDesignBar';
import type { HeaderFooterTab } from '@/components/document/DocumentHeaderFooterBar';
import { insertBlankPage, insertPageBreak } from '@/components/document/DocumentInsertBar';
import type { DocumentLinksTab } from '@/components/document/DocumentLinksBar';
import type { DocumentReferencesTab } from '@/components/document/DocumentReferencesBar';
import type { DocumentSymbolsTab } from '@/components/document/DocumentSymbolsBar';
import type { DocumentTextTab } from '@/components/document/DocumentTextBar';
import {
  autoFormatDocument,
  selectAllObjects,
  selectSimilarFormatting,
} from '@/components/document/document-editing';
import { toolbarAnimatedIcon } from '@/components/pdf/toolbar-animated-icon';
import type { AutoCorrectOptions } from '@/lib/document/autocorrect';
import { VIEW_MODES, type ViewSettings } from '@/lib/document/view';
import type { ToolbarAction } from '@/lib/toolbar';

interface BuildWysiwygFocusActionsInsertViewOptions {
  onAddComment: (quote: string) => void;
  t: import('i18next').TFunction<'translation', undefined>;
  editor: Editor;
  editingOpen: boolean;
  setEditingOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  dictateOpen: boolean;
  setDictateOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  editorPaneOpen: boolean;
  setEditorPaneOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  insertOpen: boolean;
  setInsertOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  fieldsOpen: boolean;
  setFieldsOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  contentControlsOpen: boolean;
  setContentControlsOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  viewOpen: boolean;
  setViewOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  shortcutsOpen: boolean;
  setShortcutsOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  extraBar: 'collaboration' | 'coreEditing' | 'formats' | 'macros' | 'verification' | null;
  setExtraBar: import('react').Dispatch<
    import('react').SetStateAction<
      'collaboration' | 'coreEditing' | 'formats' | 'macros' | 'verification' | null
    >
  >;
  viewSettings: ViewSettings;
  setViewSettings: import('react').Dispatch<import('react').SetStateAction<ViewSettings>>;
  undoLabels: string[];
  setUndoLabels: import('react').Dispatch<import('react').SetStateAction<string[]>>;
  autoCorrectRef: import('react').RefObject<AutoCorrectOptions>;
  linksTab: DocumentLinksTab | null;
  setLinksTab: import('react').Dispatch<import('react').SetStateAction<DocumentLinksTab | null>>;
  shapesTab: 'shapes' | 'icons' | null;
  setShapesTab: import('react').Dispatch<import('react').SetStateAction<'shapes' | 'icons' | null>>;
  smartArtOpen: boolean;
  setSmartArtOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  chartOpen: boolean;
  setChartOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  drawOpen: boolean;
  setDrawOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  mailingsOpen: boolean;
  setMailingsOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  headerFooterTab: HeaderFooterTab | null;
  setHeaderFooterTab: import('react').Dispatch<
    import('react').SetStateAction<HeaderFooterTab | null>
  >;
  textTab: DocumentTextTab | null;
  setTextTab: import('react').Dispatch<import('react').SetStateAction<DocumentTextTab | null>>;
  symbolsTab: DocumentSymbolsTab | null;
  setSymbolsTab: import('react').Dispatch<
    import('react').SetStateAction<DocumentSymbolsTab | null>
  >;
  referencesTab: DocumentReferencesTab | null;
  setReferencesTab: import('react').Dispatch<
    import('react').SetStateAction<DocumentReferencesTab | null>
  >;
  designTab: DesignTab | null;
  setDesignTab: import('react').Dispatch<import('react').SetStateAction<DesignTab | null>>;
  setToolBar: import('react').Dispatch<
    import('react').SetStateAction<
      'highlight' | 'colour' | 'table' | 'zoom' | 'font' | 'character-layout' | 'picture' | null
    >
  >;
  zoom: number;
  setZoom: import('react').Dispatch<import('react').SetStateAction<number>>;
  chain: () => ReturnType<ReturnType<Editor['chain']>['focus']>;
}

export function buildWysiwygFocusActionsInsertView({
  onAddComment,
  t,
  editor,
  editingOpen,
  setEditingOpen,
  dictateOpen,
  setDictateOpen,
  editorPaneOpen,
  setEditorPaneOpen,
  insertOpen,
  setInsertOpen,
  fieldsOpen,
  setFieldsOpen,
  contentControlsOpen,
  setContentControlsOpen,
  viewOpen,
  setViewOpen,
  shortcutsOpen,
  setShortcutsOpen,
  extraBar,
  setExtraBar,
  viewSettings,
  setViewSettings,
  undoLabels,
  setUndoLabels,
  autoCorrectRef,
  linksTab,
  setLinksTab,
  shapesTab,
  setShapesTab,
  smartArtOpen,
  setSmartArtOpen,
  chartOpen,
  setChartOpen,
  drawOpen,
  setDrawOpen,
  mailingsOpen,
  setMailingsOpen,
  headerFooterTab,
  setHeaderFooterTab,
  textTab,
  setTextTab,
  symbolsTab,
  setSymbolsTab,
  referencesTab,
  setReferencesTab,
  designTab,
  setDesignTab,
  setToolBar,
  zoom,
  setZoom,
  chain,
}: BuildWysiwygFocusActionsInsertViewOptions): ToolbarAction[] {
  return [
    {
      id: 'document.insert',
      label: t('document.insert', 'Insert'),
      icon: FilePlus2,
      submenu: [
        {
          id: 'document.insert.cover-page',
          label: t('document.coverPage', 'Cover page'),
          checked: insertOpen,
          onSelect: () => setInsertOpen((open) => !open),
        },
        {
          id: 'document.insert.blank-page',
          label: t('document.blankPage', 'Blank page'),
          onSelect: () => insertBlankPage(editor),
        },
        {
          id: 'document.insert.page-break',
          label: t('document.pageBreak', 'Page break'),
          shortcut: 'Ctrl+Enter',
          onSelect: () => insertPageBreak(editor),
        },
        {
          id: 'document.insert.hyperlink',
          label: t('document.linkHyperlink', 'Hyperlink'),
          shortcut: 'Ctrl+K',
          separatorBefore: true,
          checked: linksTab === 'hyperlink',
          onSelect: () => setLinksTab('hyperlink'),
        },
        {
          id: 'document.insert.bookmark',
          label: t('document.linkBookmark', 'Bookmark'),
          checked: linksTab === 'bookmark',
          onSelect: () => setLinksTab('bookmark'),
        },
        {
          id: 'document.insert.cross-reference',
          label: t('document.linkCrossReference', 'Cross-reference'),
          checked: linksTab === 'cross-reference',
          onSelect: () => setLinksTab('cross-reference'),
        },
        {
          id: 'document.insert.field',
          label: t('document.fieldInsert', 'Insert field'),
          shortcut: 'Ctrl+F9',
          checked: fieldsOpen,
          onSelect: () => setFieldsOpen((open) => !open),
        },
        {
          id: 'document.insert.content-controls',
          label: t('document.contentControls.title', 'Content controls'),
          checked: contentControlsOpen,
          onSelect: () => setContentControlsOpen((open) => !open),
        },
        {
          id: 'document.insert.shapes',
          label: t('document.shapes', 'Shapes'),
          separatorBefore: true,
          checked: shapesTab === 'shapes',
          onSelect: () => setShapesTab('shapes'),
        },
        {
          id: 'document.insert.smartart',
          label: t('document.smartArt', 'SmartArt'),
          checked: smartArtOpen,
          onSelect: () => setSmartArtOpen(true),
        },
        {
          id: 'document.insert.chart',
          label: t('document.chart', 'Chart'),
          checked: chartOpen,
          onSelect: () => setChartOpen(true),
        },
        {
          id: 'document.insert.icons',
          label: t('document.icons', 'Icons'),
          checked: shapesTab === 'icons',
          onSelect: () => setShapesTab('icons'),
        },
        {
          id: 'document.insert.mailings',
          label: t('document.mailings', 'Mailings'),
          checked: mailingsOpen,
          onSelect: () => setMailingsOpen(true),
        },
        {
          id: 'document.insert.drawing',
          label: t('document.drawCanvas', 'Drawing canvas'),
          checked: drawOpen,
          onSelect: () => setDrawOpen(true),
        },
        {
          id: 'document.insert.header',
          label: t('document.header', 'Header'),
          separatorBefore: true,
          checked: headerFooterTab === 'header',
          onSelect: () => setHeaderFooterTab('header'),
        },
        {
          id: 'document.insert.footer',
          label: t('document.footer', 'Footer'),
          checked: headerFooterTab === 'footer',
          onSelect: () => setHeaderFooterTab('footer'),
        },
        {
          id: 'document.insert.page-number',
          label: t('document.hfPageNumber', 'Page number'),
          checked: headerFooterTab === 'page-number',
          onSelect: () => setHeaderFooterTab('page-number'),
        },
        {
          id: 'document.insert.text-box',
          label: t('document.textBox', 'Text box'),
          separatorBefore: true,
          checked: textTab === 'textbox',
          onSelect: () => setTextTab('textbox'),
        },
        {
          id: 'document.insert.quick-parts',
          label: t('document.quickParts', 'Quick Parts'),
          checked: textTab === 'quickparts',
          onSelect: () => setTextTab('quickparts'),
        },
        {
          id: 'document.insert.wordart',
          label: t('document.wordArt', 'WordArt'),
          checked: textTab === 'wordart',
          onSelect: () => setTextTab('wordart'),
        },
        {
          id: 'document.insert.drop-cap',
          label: t('document.dropCap', 'Drop cap'),
          checked: textTab === 'dropcap',
          onSelect: () => setTextTab('dropcap'),
        },
        {
          id: 'document.insert.signature-line',
          label: t('document.signatureLine', 'Signature line'),
          checked: textTab === 'signature',
          onSelect: () => setTextTab('signature'),
        },
        {
          id: 'document.insert.date-time',
          label: t('document.dateTime', 'Date & time'),
          checked: textTab === 'datetime',
          onSelect: () => setTextTab('datetime'),
        },
        {
          id: 'document.insert.object',
          label: t('document.object', 'Object'),
          checked: textTab === 'object',
          onSelect: () => setTextTab('object'),
        },
        {
          id: 'document.insert.symbol',
          label: t('document.symSymbols', 'Symbols'),
          separatorBefore: true,
          checked: symbolsTab === 'symbols',
          onSelect: () => setSymbolsTab('symbols'),
        },
        {
          id: 'document.insert.special-character',
          label: t('document.symSpecial', 'Special characters'),
          checked: symbolsTab === 'special',
          onSelect: () => setSymbolsTab('special'),
        },
        {
          id: 'document.insert.equation',
          label: t('document.symEquation', 'Equation'),
          shortcut: 'Alt+=',
          checked: symbolsTab === 'equation',
          onSelect: () => setSymbolsTab('equation'),
        },
        {
          id: 'document.insert.emoji',
          label: t('document.symEmoji', 'Emoji'),
          checked: symbolsTab === 'emoji',
          onSelect: () => setSymbolsTab('emoji'),
        },
        {
          id: 'document.references.contents',
          label: t('document.refContents', 'Contents'),
          separatorBefore: true,
          checked: referencesTab === 'contents',
          onSelect: () => setReferencesTab('contents'),
        },
        {
          id: 'document.references.footnote',
          label: t('document.refFootnote', 'Footnote'),
          shortcut: 'Ctrl+Alt+F',
          checked: referencesTab === 'footnotes',
          onSelect: () => setReferencesTab('footnotes'),
        },
        {
          id: 'document.references.citations',
          label: t('document.refCitations', 'Citations'),
          checked: referencesTab === 'citations',
          onSelect: () => setReferencesTab('citations'),
        },
        {
          id: 'document.references.caption',
          label: t('document.refCaptions', 'Captions'),
          checked: referencesTab === 'captions',
          onSelect: () => setReferencesTab('captions'),
        },
        {
          id: 'document.references.index',
          label: t('document.refIndex', 'Index'),
          shortcut: 'Alt+Shift+X',
          checked: referencesTab === 'index',
          onSelect: () => setReferencesTab('index'),
        },
        {
          id: 'document.references.authorities',
          label: t('document.refAuthorities', 'Authorities'),
          shortcut: 'Alt+Shift+I',
          checked: referencesTab === 'authorities',
          onSelect: () => setReferencesTab('authorities'),
        },
      ],
    },
    {
      id: 'document.design',
      label: t('document.design', 'Design'),
      icon: FilePlus2,
      submenu: (
        [
          'themes',
          'colours',
          'fonts',
          'effects',
          'styles',
          'spacing',
          'watermark',
          'background',
          'borders',
        ] as DesignTab[]
      ).map((designTabId) => ({
        id: `document.design.${designTabId}`,
        label: t(`document.designTab.${designTabId}`, designTabId),
        checked: designTab === designTabId,
        onSelect: () => setDesignTab(designTabId),
      })),
    },
    {
      id: 'document.comment-selection',
      label: t('document.comment', 'Add comment'),
      icon: toolbarAnimatedIcon(MessageSquareIcon),
      onSelect: () => {
        const { from, to } = editor.state.selection;
        onAddComment(editor.state.doc.textBetween(from, to, ' '));
      },
    },
    ...(editor.isActive('table')
      ? [
          {
            id: 'document.table-tools',
            label: t('document.tableTools', 'Table'),
            icon: TableIcon,
            separatorBefore: true,
            submenu: [
              {
                id: 'document.table.add-row',
                label: t('document.addRow', '+ Row'),
                onSelect: () => chain().addRowAfter().run(),
              },
              {
                id: 'document.table.add-column',
                label: t('document.addColumn', '+ Column'),
                onSelect: () => chain().addColumnAfter().run(),
              },
              {
                id: 'document.table.delete-row',
                label: t('document.deleteRow', '− Row'),
                onSelect: () => chain().deleteRow().run(),
              },
              {
                id: 'document.table.delete-column',
                label: t('document.deleteColumn', '− Column'),
                onSelect: () => chain().deleteColumn().run(),
              },
              {
                id: 'document.table.delete',
                label: t('document.deleteTable', 'Delete table'),
                destructive: true,
                onSelect: () => chain().deleteTable().run(),
              },
            ],
          },
        ]
      : []),
    {
      id: 'edit.undo',
      label: t('document.undo', 'Undo'),
      icon: toolbarAnimatedIcon(UndoIcon),
      shortcut: '⌘Z',
      separatorBefore: true,
      onSelect: () => {
        chain().undo().run();
        setUndoLabels((labels) => labels.slice(0, -1));
      },
      // Multi-level undo dropdown: undo N actions at once.
      submenu: undoLabels.slice(-10).map((_, index, recent) => {
        const count = index + 1;
        const names = undoLabels.slice(-count).reverse().join(', ');
        void recent;
        return {
          id: `edit.undo.${count}`,
          label: `${t('document.undoActions', { count, defaultValue: `Undo ${count} actions` })}: ${names}`,
          onSelect: () => {
            for (let i = 0; i < count; i += 1) editor.commands.undo();
            setUndoLabels((labels) => labels.slice(0, -count));
            editor.commands.focus();
          },
        };
      }),
    },
    {
      id: 'edit.redo',
      label: t('document.redo', 'Redo'),
      icon: toolbarAnimatedIcon(RedoIcon),
      shortcut: '⇧⌘Z',
      onSelect: () => chain().redo().run(),
    },
    {
      id: 'document.editing',
      label: t('document.editing', 'Editing'),
      separatorBefore: true,
      submenu: [
        {
          id: 'document.editing.options',
          label: t('document.editingOptions', 'AutoCorrect / AutoText / Selection…'),
          checked: editingOpen,
          onSelect: () => setEditingOpen((open) => !open),
        },
        {
          id: 'document.editing.select-similar',
          label: t('document.selectSimilar', 'Select text with similar formatting'),
          onSelect: () => selectSimilarFormatting(editor),
        },
        {
          id: 'document.editing.select-objects',
          label: t('document.selectObjects', 'Select objects'),
          onSelect: () => selectAllObjects(editor),
        },
        {
          id: 'document.editing.extend',
          label: t('document.extendSelection', 'Extend selection (F8)'),
          shortcut: 'F8',
          onSelect: () => {
            editor.commands.focus();
            editor.view.dom.dispatchEvent(
              new KeyboardEvent('keydown', { code: 'F8', bubbles: true }),
            );
          },
        },
        {
          id: 'document.editing.autoformat',
          label: t('document.autoFormatDocument', 'AutoFormat document'),
          onSelect: () => autoFormatDocument(editor, autoCorrectRef.current),
        },
        {
          id: 'document.editing.dictate',
          label: t('document.dictate', 'Dictate'),
          checked: dictateOpen,
          onSelect: () => setDictateOpen((open) => !open),
        },
        {
          id: 'document.editing.editor-pane',
          label: t('document.editorPane', 'Editor'),
          shortcut: 'F7',
          checked: editorPaneOpen,
          onSelect: () => setEditorPaneOpen((open) => !open),
        },
        {
          id: 'document.editing.repeat',
          label: t('document.repeat', 'Repeat'),
          shortcut: 'F4',
          onSelect: () => {
            editor.commands.focus();
            editor.view.dom.dispatchEvent(
              new KeyboardEvent('keydown', { code: 'F4', bubbles: true }),
            );
          },
        },
      ],
    },
    {
      id: 'document.view',
      label: t('document.view', 'View'),
      icon: FilePlus2,
      separatorBefore: true,
      submenu: [
        ...VIEW_MODES.map((mode) => ({
          id: `document.view.${mode}`,
          label: t(`document.viewMode.${mode}`, mode),
          checked: viewSettings.mode === mode,
          onSelect: () => {
            setViewSettings((v) => ({ ...v, mode }));
            setViewOpen(true);
          },
        })),
        {
          id: 'document.view.options',
          label: t('document.viewOptions', 'View options…'),
          separatorBefore: true,
          checked: viewOpen,
          onSelect: () => setViewOpen((open) => !open),
        },
        {
          id: 'document.view.navigation',
          label: t('document.viewNavigation', 'Navigation pane'),
          checked: viewSettings.navigationPane,
          onSelect: () => {
            setViewSettings((v) => ({ ...v, navigationPane: !v.navigationPane }));
            setViewOpen(true);
          },
        },
        {
          id: 'document.view.shortcuts',
          label: t('document.shortcutsTitle', 'Keyboard shortcuts'),
          shortcut: 'Ctrl+Alt+K',
          checked: shortcutsOpen,
          onSelect: () => setShortcutsOpen((open) => !open),
        },
        ...(
          [
            ['collaboration', t('document.collaboration', 'Share / collaboration')],
            ['coreEditing', t('document.coreEditing', 'Core editing')],
            ['formats', t('document.formats', 'File formats')],
            ['macros', t('document.macros', 'Macros / Trust Center')],
            ['verification', t('document.verification', 'Verification')],
          ] as Array<
            ['collaboration' | 'coreEditing' | 'formats' | 'macros' | 'verification', string]
          >
        ).map(([id, label]) => ({
          id: `document.view.${id}`,
          label,
          checked: extraBar === id,
          onSelect: () => setExtraBar((open) => (open === id ? null : id)),
        })),
        {
          id: 'document.view.split',
          label: t('document.viewSplit', 'Split window'),
          checked: viewSettings.split,
          onSelect: () => setViewSettings((v) => ({ ...v, split: !v.split })),
        },
      ],
    },
    {
      id: 'document.zoom',
      label: `${t('document.zoom', 'Zoom')}: ${zoom}%`,
      icon: ZoomIn,
      separatorBefore: true,
      submenu: [
        ...[50, 75, 100, 125, 150, 200].map((preset) => ({
          id: `document.zoom.${preset}`,
          label: `${preset}%`,
          checked: zoom === preset,
          onSelect: () => setZoom(preset),
        })),
        {
          id: 'document.zoom.custom',
          label: t('document.zoomCustom', 'Zoom slider…'),
          separatorBefore: true,
          onSelect: () => setToolBar((open) => (open === 'zoom' ? null : 'zoom')),
        },
      ],
    },
  ];
}
