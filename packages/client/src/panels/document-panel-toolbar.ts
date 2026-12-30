/** Extracted from DocumentPanel (ratchet split); behaviour unchanged. */

import { toolbarAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import {
  BookTextIcon,
  DownloadIcon,
  EyeIcon,
  FileTextIcon,
  FolderOpenIcon,
  MessageSquareIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  SearchIcon,
} from 'lucide-animated';
import { FilePlus2, Save } from 'lucide-react';
import type { DocumentSidebarTab } from '@/components/document/DocumentSidebar';
import { toolbarAnimatedIcon } from '@/components/pdf/toolbar-animated-icon';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import {
  applyMarginPreset,
  type DocumentMode,
  type DocumentPageSetup,
  type DocumentSource,
  MARGIN_PRESETS,
  type MarginPresetId,
  marginPresetFor,
  PAPER_SIZES,
  type PaperSizeId,
} from '@/lib/document';
import { DOCUMENT_TEMPLATES, type DocumentTemplateId } from '@/lib/document/templates';
import type { tiptapStatistics } from '@/lib/document/tiptap-statistics';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';
import type { SaveStatus } from './DocumentPanel';

const MODES: Array<{ id: DocumentMode; label: string }> = [
  { id: 'wysiwyg', label: 'Editor' },
  { id: 'typst', label: 'Typst' },
  { id: 'latex', label: 'LaTeX' },
  { id: 'markdown', label: 'Markdown' },
  { id: 'pdf', label: 'PDF' },
];

interface UseDocumentPanelToolbarOptions {
  panelId: string;
  onOpenSource: ((source: DocumentSource) => void) | undefined;
  t: import('i18next').TFunction<'translation', undefined>;
  title: string;
  sourcePath: string | null;
  mode: DocumentMode;
  loading: boolean;
  pageSetup: DocumentPageSetup;
  setPendingQuote: import('react').Dispatch<import('react').SetStateAction<string | null>>;
  sidebarOpen: boolean;
  setSidebarOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  setSidebarTab: import('react').Dispatch<import('react').SetStateAction<DocumentSidebarTab>>;
  pdfToolsOpen: boolean;
  setPdfToolsOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  setPageSetupOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  setWordCountOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  saveStatus: SaveStatus;
  converting: boolean;
  setSaveAsOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  setSaveAsPath: import('react').Dispatch<import('react').SetStateAction<string>>;
  tools: { pandoc: string | null; typst: string | null } | null;
  fileInputRef: import('react').RefObject<HTMLInputElement | null>;
  switchMode: (next: DocumentMode) => Promise<void>;
  saveRef: import('react').RefObject<(announce?: boolean) => Promise<void>>;
  exportAs: (
    format: 'pdf' | 'docx' | 'odt' | 'md' | 'tex' | 'html' | 'typ' | 'txt',
  ) => Promise<void>;
  handleCommand: (action: string) => void;
  statistics: ReturnType<typeof tiptapStatistics>;
  applyPageSetup: (setup: DocumentPageSetup) => void;
  setVersionHistoryOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
}

export function useDocumentPanelToolbar({
  panelId,
  onOpenSource,
  t,
  title,
  sourcePath,
  mode,
  loading,
  pageSetup,
  setPendingQuote,
  sidebarOpen,
  setSidebarOpen,
  setSidebarTab,
  pdfToolsOpen,
  setPdfToolsOpen,
  setPageSetupOpen,
  setWordCountOpen,
  saveStatus,
  converting,
  setSaveAsOpen,
  setSaveAsPath,
  tools,
  fileInputRef,
  switchMode,
  saveRef,
  exportAs,
  handleCommand,
  statistics,
  applyPageSetup,
  setVersionHistoryOpen,
}: UseDocumentPanelToolbarOptions) {
  const exportItems = (
    [
      ['pdf', 'PDF'],
      ['docx', 'Word (.docx)'],
      ['odt', 'OpenDocument (.odt)'],
      ['md', 'Markdown'],
      ['tex', 'LaTeX'],
      ['typ', 'Typst'],
      ['html', 'HTML'],
      ['txt', 'Plain text'],
    ] as const
  ).map(([format, label]) => ({
    id: `document.export.${format}`,
    label,
    onSelect: () => void exportAs(format),
  }));

  useToolbarContributions(panelId, {
    menus: {
      file: [
        ...(onOpenSource
          ? [
              {
                id: 'document.open',
                label: t('document.open', 'Open document…'),
                icon: toolbarAnimatedIcon(FolderOpenIcon),
                onSelect: () => fileInputRef.current?.click(),
              },
              {
                id: 'document.new',
                label: t('document.new', 'New document'),
                icon: FilePlus2,
                submenu: (Object.keys(DOCUMENT_TEMPLATES) as DocumentTemplateId[]).map(
                  (template) => ({
                    id: `document.new.${template}`,
                    label: t(`document.template.${template}`, DOCUMENT_TEMPLATES[template].label),
                    onSelect: () =>
                      onOpenSource({
                        kind: 'untitled',
                        id: crypto.randomUUID(),
                        template,
                      }),
                  }),
                ),
              },
            ]
          : []),
        {
          id: 'file.save',
          label: t('document.save', 'Save'),
          icon: Save,
          shortcut: '⌘S',
          separatorBefore: Boolean(onOpenSource),
          onSelect: () => void saveRef.current(true),
        },
        {
          id: 'document.save-as',
          label: t('document.saveAs', 'Save as…'),
          icon: Save,
          onSelect: () => {
            setSaveAsPath(sourcePath ?? `documents/${title.replace(/\.[^.]+$/, '')}.md`);
            setSaveAsOpen(true);
          },
        },
        {
          id: 'document.version-history',
          label: t('dataLoss.versionHistory'),
          onSelect: () => setVersionHistoryOpen(true),
        },
        {
          id: 'document.export',
          label: t('document.export', 'Export'),
          icon: toolbarAnimatedIcon(DownloadIcon),
          submenu: exportItems,
        },
      ],
      edit: [
        {
          id: 'document.find',
          label: t('document.find', 'Find & replace'),
          icon: toolbarAnimatedIcon(SearchIcon),
          shortcut: '⌘F',
          onSelect: () => handleCommand('find'),
        },
        {
          id: 'document.comment',
          label: t('document.addComment', 'Add comment'),
          icon: toolbarAnimatedIcon(MessageSquareIcon),
          disabled: mode !== 'wysiwyg',
          onSelect: () => {
            setPendingQuote('');
            setSidebarTab('comments');
            setSidebarOpen(true);
          },
        },
      ],
      view: [
        ...MODES.map((entry) => ({
          id: `document.mode.${entry.id}`,
          label: t(`document.mode.${entry.id}`, entry.label),
          checked: mode === entry.id,
          onSelect: () => void switchMode(entry.id),
        })),
        {
          id: 'document.sidebar',
          label: sidebarOpen
            ? t('document.hideSidebar', 'Hide sidebar')
            : t('document.showSidebar', 'Show sidebar'),
          icon: toolbarAnimatedIcon(sidebarOpen ? PanelLeftCloseIcon : PanelLeftOpenIcon),
          checked: sidebarOpen,
          separatorBefore: true,
          onSelect: () => setSidebarOpen((open) => !open),
        },
        {
          id: 'document.pdf-tools',
          label: t('document.pdfTools', 'PDF tools'),
          icon: toolbarAnimatedIcon(FileTextIcon),
          checked: pdfToolsOpen,
          disabled: mode !== 'pdf',
          onSelect: () => setPdfToolsOpen((open) => !open),
        },
      ],
      panel: {
        label: t('document.title', 'Document'),
        items: [
          {
            id: 'document.cycle-mode',
            label: t('document.cycleMode', 'Cycle mode'),
            shortcut: '⌥⌘M',
            onSelect: () => handleCommand('cycle-mode'),
          },
          {
            id: 'document.export-pdf',
            label: t('document.exportPdf', 'Export as PDF'),
            icon: toolbarAnimatedIcon(DownloadIcon),
            shortcut: '⇧⌘E',
            onSelect: () => void exportAs('pdf'),
          },
          {
            id: 'document.outline',
            label: t('document.outline', 'Outline'),
            icon: toolbarAnimatedIcon(BookTextIcon),
            shortcut: '⇧⌘O',
            separatorBefore: true,
            onSelect: () => handleCommand('toggle-outline'),
          },
          {
            id: 'document.comments',
            label: t('document.comments', 'Comments'),
            icon: toolbarAnimatedIcon(MessageSquareIcon),
            onSelect: () => handleCommand('toggle-comments'),
          },
          {
            id: 'document.page-setup',
            label: t('document.pageSetupMenu', 'Page setup…'),
            icon: toolbarAnimatedIcon(FileTextIcon),
            separatorBefore: true,
            onSelect: () => setPageSetupOpen(true),
          },
          {
            id: 'document.margins',
            label: t('document.marginsMenu', 'Margins'),
            submenu: (Object.keys(MARGIN_PRESETS) as MarginPresetId[]).map((preset) => ({
              id: `document.margins.${preset}`,
              label: t(`document.marginPreset.${preset}`, MARGIN_PRESETS[preset].label),
              checked: marginPresetFor(pageSetup) === preset,
              onSelect: () => applyPageSetup(applyMarginPreset(pageSetup, preset)),
            })),
          },
          {
            id: 'document.paper-size',
            label: t('document.paperSizeMenu', 'Paper size'),
            submenu: (Object.keys(PAPER_SIZES) as PaperSizeId[]).map((paper) => ({
              id: `document.paper.${paper}`,
              label: `${PAPER_SIZES[paper].label} (${PAPER_SIZES[paper].widthCm} × ${PAPER_SIZES[paper].heightCm} cm)`,
              checked: pageSetup.paper === paper,
              onSelect: () => applyPageSetup({ ...pageSetup, paper }),
            })),
          },
          {
            id: 'document.word-count',
            label: t('document.wordCount', 'Word count…'),
            icon: toolbarAnimatedIcon(BookTextIcon),
            onSelect: () => setWordCountOpen(true),
          },
          ...(mode === 'pdf'
            ? [
                {
                  id: 'document.extract',
                  label: t('document.extractToEditor', 'Extract text to editor'),
                  icon: toolbarAnimatedIcon(FileTextIcon),
                  onSelect: () => void switchMode('wysiwyg'),
                },
              ]
            : []),
        ],
      },
    },
    actions: [
      {
        id: 'file.save',
        label:
          saveStatus === 'unsaved'
            ? t('document.saveDirty', 'Save (unsaved changes)')
            : t('document.save', 'Save'),
        icon: Save,
        shortcut: '⌘S',
        onSelect: () => void saveRef.current(true),
      },
      {
        id: 'document.export-pdf',
        label: t('document.exportPdf', 'Export as PDF'),
        icon: toolbarAnimatedIcon(DownloadIcon),
        onSelect: () => void exportAs('pdf'),
      },
      {
        id: 'document.find',
        label: t('document.find', 'Find & replace'),
        icon: toolbarAnimatedIcon(SearchIcon),
        shortcut: '⌘F',
        onSelect: () => handleCommand('find'),
      },
      {
        id: 'document.mode',
        label: `${t('document.mode', 'Mode')}: ${t(
          `document.mode.${mode}`,
          MODES.find((entry) => entry.id === mode)?.label ?? mode,
        )}`,
        icon: toolbarAnimatedIcon(FileTextIcon),
        disabled: converting || loading,
        submenu: MODES.map((entry) => ({
          id: `document.mode.${entry.id}`,
          label: t(`document.mode.${entry.id}`, entry.label),
          checked: mode === entry.id,
          onSelect: () => void switchMode(entry.id),
        })),
      },
      {
        id: 'document.sidebar',
        label: sidebarOpen
          ? t('document.hideSidebar', 'Hide sidebar')
          : t('document.showSidebar', 'Show sidebar'),
        icon: toolbarAnimatedIcon(sidebarOpen ? PanelLeftCloseIcon : PanelLeftOpenIcon),
        checked: sidebarOpen,
        onSelect: () => {
          setSidebarOpen((open) => {
            writeScopedMirror('dockflow-document-sidebar', open ? 'closed' : 'open');
            return !open;
          });
        },
      },
      ...(mode === 'pdf'
        ? [
            {
              id: 'document.pdf-tools',
              label: t('document.pdfTools', 'PDF tools'),
              icon: toolbarAnimatedIcon(EyeIcon),
              checked: pdfToolsOpen,
              onSelect: () => setPdfToolsOpen((open) => !open),
            },
          ]
        : []),
    ],
    context: [
      {
        id: 'file.save',
        label: t('document.save', 'Save'),
        icon: Save,
        shortcut: '⌘S',
        onSelect: () => void saveRef.current(true),
      },
      {
        id: 'document.export',
        label: t('document.export', 'Export'),
        icon: toolbarAnimatedIcon(DownloadIcon),
        submenu: exportItems,
      },
      {
        id: 'document.find',
        label: t('document.find', 'Find & replace'),
        icon: toolbarAnimatedIcon(SearchIcon),
        shortcut: '⌘F',
        separatorBefore: true,
        onSelect: () => handleCommand('find'),
      },
      {
        id: 'document.page-setup',
        label: t('document.pageSetupMenu', 'Page setup…'),
        icon: toolbarAnimatedIcon(FileTextIcon),
        onSelect: () => setPageSetupOpen(true),
      },
      {
        id: 'document.word-count',
        label: t('document.wordCount', 'Word count…'),
        icon: toolbarAnimatedIcon(BookTextIcon),
        onSelect: () => setWordCountOpen(true),
      },
    ],
    status: [
      {
        id: 'document.status',
        label: [
          sourcePath ?? title,
          converting ? t('document.converting', 'Converting…') : null,
          t(`document.mode.${mode}`, mode),
          saveStatus === 'saving'
            ? t('document.saving', 'Saving…')
            : saveStatus === 'unsaved'
              ? t('document.unsaved', 'Unsaved')
              : saveStatus === 'error'
                ? t('document.saveError', 'Save error (kept locally)')
                : t('document.saved', 'Saved'),
          tools && (tools.pandoc === null || tools.typst === null)
            ? t('document.toolsMissing', 'pandoc/typst binary missing')
            : null,
        ]
          .filter(Boolean)
          .join(' · '),
        icon: toolbarAnimatedIcon(FileTextIcon),
      },
      ...(mode !== 'pdf'
        ? [
            {
              id: 'document.word-count',
              label: t('document.counts', {
                words: statistics.words,
                characters: statistics.characters,
                defaultValue: `${statistics.words} words · ${statistics.characters} characters`,
              }),
              icon: toolbarAnimatedIcon(BookTextIcon),
            },
          ]
        : []),
    ],
  });
}
