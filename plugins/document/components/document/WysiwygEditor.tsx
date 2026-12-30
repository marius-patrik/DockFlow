import { toolbarAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { AutoCorrectOptions } from '@dockflow/plugin-document/functions/autocorrect';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { ToolbarAction } from '@dockflow/lib/toolbar';
import { useToolbarFocus } from '@dockflow/lib/toolbar-focus';
import type { Editor } from '@tiptap/react';
import { BoldIcon, ItalicIcon } from 'lucide-animated';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AutoCorrectOptions } from '../../functions/autocorrect';
import {
  FONT_FAMILIES,
  FONT_SIZES_PT,
  growFontSize,
  isEmptyCharacterFormat,
  normalizeCharacterFormat,
} from '../../functions/character-format';
import { designStyleOverrides, normalizeDocumentDesign } from '../../functions/design';
import type { PageSetup } from '../../functions/document';
import {
  type CapturedFormatting,
  type DocumentStyle,
  normalizeStyleId,
  styleCatalogue,
  stylesInUse,
} from '../../functions/styles';
import {
  immersiveTransform,
  normalizeViewSettings,
  outlineEntries,
  statusStats,
  type ViewSettings,
} from '@dockflow/plugin-document/functions/view';
import type { Editor } from '@tiptap/react';
import { BoldIcon, ItalicIcon } from 'lucide-animated';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DesignTab } from '@/components/document/DocumentDesignBar';
import { type FieldsSettings, loadFieldsSettings } from '@/components/document/DocumentFieldsBar';
import type { DocumentFindMode } from '@/components/document/DocumentFindBar';
import type { HeaderFooterTab } from '@/components/document/DocumentHeaderFooterBar';
import type { LayoutTab } from '@/components/document/DocumentLayoutBar';
import type { DocumentLinksTab } from '@/components/document/DocumentLinksBar';
import type { DocumentReferencesTab } from '@/components/document/DocumentReferencesBar';
import { TRACK_CHANGES_KEY } from '@/components/document/DocumentReviewBar';
import type { DocumentSymbolsTab } from '@/components/document/DocumentSymbolsBar';
import type { DocumentTextTab } from '@/components/document/DocumentTextBar';
import { VIEW_SETTINGS_KEY } from '@/components/document/DocumentViewBar';
import {
  type EditingRange,
  loadAutoCorrectOptions,
  loadUserAutoText,
} from '@/components/document/document-editing';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import type { PageSetup } from '@/lib/document';
import type { ToolbarAction } from '@/lib/toolbar';
import { useToolbarFocus } from '@/lib/toolbar-focus';
import { useTRPCClient } from '@/lib/trpc';
} from '../../functions/view';
import { getDocumentHost } from '../document-host/get-document-host';
import { toolbarAnimatedIcon } from '../pdf/animated-icon';
import type { DesignTab } from './DocumentDesignBar';
import { type FieldsSettings, loadFieldsSettings } from './DocumentFieldsBar';
import type { DocumentFindMode } from './DocumentFindBar';
import type { HeaderFooterTab } from './DocumentHeaderFooterBar';
import type { LayoutTab } from './DocumentLayoutBar';
import type { DocumentLinksTab } from './DocumentLinksBar';
import type { DocumentReferencesTab } from './DocumentReferencesBar';
import { TRACK_CHANGES_KEY } from './DocumentReviewBar';
import type { DocumentSymbolsTab } from './DocumentSymbolsBar';
import type { DocumentTextTab } from './DocumentTextBar';
import { VIEW_SETTINGS_KEY } from './DocumentViewBar';
import { type EditingRange, loadAutoCorrectOptions, loadUserAutoText } from './document-editing';
import { WysiwygEditorBars } from './WysiwygEditorBars';
import { WysiwygEditorPage } from './WysiwygEditorPage';
import { useWysiwygEditorEffects } from './wysiwyg-editor-effects';
import { useWysiwygEditorInstance } from './wysiwyg-editor-instance';
import { clampZoom, ZOOM_STORAGE_KEY } from './wysiwyg-extensions';
import { buildWysiwygFocusActionsFormatting } from './wysiwyg-focus-actions-formatting';
import { buildWysiwygFocusActionsInsertView } from './wysiwyg-focus-actions-insert-view';
import { buildWysiwygFocusActionsStructure } from './wysiwyg-focus-actions-structure';
import { buildWysiwygStyleAction } from './wysiwyg-focus-actions-style';
import { useWysiwygStyleActions } from './wysiwyg-style-actions';
import './document.css';
import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';

/**
 * Tiptap WYSIWYG editor: formatting tools register as the focused
 * target of the global toolbar (.agents/notes/requirements/global-toolbar.md) — no
 * in-panel formatting bar. Page-styled surface driven by page setup,
 * find/replace bars stay as transient content UI.
 *
 * Static lucide-react icons only where lucide-animated 1.0.5 has no
 * equivalent (Strikethrough, headings, lists variants, Table, Image,
 * Quote, Code, Highlighter, AlignJustify, Minus).
 */

export interface WysiwygApi {
  editor: Editor;
  applyParagraphStyle: (styleId: string) => void;
  applyCharacterStyle: (styleId: string | null) => void;
  /** Clear direct formatting, keep styles (§13). */
  clearDirectFormatting: () => void;
  /** Clear style to Normal, keep direct formatting (§13). */
  clearStyleKeepingDirect: () => void;
  /** Insert a style separator at the cursor (Ctrl+Alt+Enter). */
  insertStyleSeparator: () => void;
  currentParagraphStyleId: () => string;
  /** Selection formatting for create/update style + inspector. */
  captureFormatting: () => CapturedFormatting;
  findNext: (query: string) => boolean;
  selectQuote: (quote: string) => boolean;
  scrollToBlock: (blockIndex: number) => void;
}

interface Props {
  /** Dockview panel id, for the global-toolbar focused target. */
  panelId: string;
  initialDoc: unknown;
  pageSetup: PageSetup;
  /** Page-setup edits from the Header & Footer bar. */
  onPageSetup?: ((setup: PageSetup) => void) | undefined;
  /** Document title for {title} header/footer fields. */
  documentTitle?: string | undefined;
  /** Increment to open the find bar (Cmd+F / omnibar). */
  findSignal: number;
  onChange: (doc: unknown, html: string) => void;
  onReady: (api: WysiwygApi | null) => void;
  onAddComment: (quote: string) => void;
  onCounts: (words: number, characters: number) => void;
  /** User-defined styles + built-in overrides for this document. */
  customStyles: DocumentStyle[];
  /** Shift+F1 reveal formatting: open the Styles pane inspector. */
  onRevealFormatting: () => void;
  /** Selection moved (inspector refresh). */
  onSelectionChange: () => void;
}

export function WysiwygEditor({
  panelId,
  initialDoc,
  pageSetup,
  onPageSetup,
  documentTitle,
  findSignal,
  onChange,
  onReady,
  onAddComment,
  onCounts,
  customStyles,
  onRevealFormatting,
  onSelectionChange,
}: Props) {
  const design = pageSetup.design ? normalizeDocumentDesign(pageSetup.design) : null;
  const effectiveStyles = design
    ? [...designStyleOverrides(design), ...customStyles]
    : customStyles;
  const catalogue = styleCatalogue(effectiveStyles);
  const catalogueRef = useRef(catalogue);
  catalogueRef.current = catalogue;
  const revealRef = useRef(onRevealFormatting);
  revealRef.current = onRevealFormatting;
  const selectionChangeRef = useRef(onSelectionChange);
  selectionChangeRef.current = onSelectionChange;
  const { t } = useTranslation();
  const trpcClient = getDocumentHost().useDocumentApi();
  const trpcClientRef = useRef(trpcClient);
  trpcClientRef.current = trpcClient;
  const [findMode, setFindMode] = useState<DocumentFindMode | null>(null);
  const [editingOpen, setEditingOpen] = useState(false);
  const [dictateOpen, setDictateOpen] = useState(false);
  const [editorPaneOpen, setEditorPaneOpen] = useState(false);
  const [reviewTab, setReviewTab] = useState<
    'comments' | 'tracking' | 'thesaurus' | 'word-count' | null
  >(null);
  const [insertOpen, setInsertOpen] = useState(false);
  const [fieldsOpen, setFieldsOpen] = useState(false);
  const [contentControlsOpen, setContentControlsOpen] = useState(false);
  const [fieldsSettings, setFieldsSettings] = useState<FieldsSettings>(loadFieldsSettings);
  const fieldsSettingsRef = useRef(fieldsSettings);
  fieldsSettingsRef.current = fieldsSettings;
  const [viewOpen, setViewOpen] = useState(false);
  const [accessibilityOpen, setAccessibilityOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  // Bars whose registration was lost in merge union (backstage §1,
  // collaboration, core editing §23, formats §22, macros, verification
  // §24); Backstage Tell Me links route through openExtraBar.
  const [backstageOpen, setBackstageOpen] = useState(false);
  const [extraBar, setExtraBar] = useState<
    'collaboration' | 'coreEditing' | 'formats' | 'macros' | 'verification' | null
  >(null);
  const openExtraBar = (id: string) => {
    setBackstageOpen(false);
    if (id === 'print') setPrintOpen(true);
    else if (id === 'accessibility') setAccessibilityOpen(true);
    else if (id === 'shortcuts') setShortcutsOpen(true);
    else if (
      id === 'collaboration' ||
      id === 'coreEditing' ||
      id === 'formats' ||
      id === 'macros' ||
      id === 'verification'
    )
      setExtraBar(id);
  };
  const [keytipsOpen, setKeytipsOpen] = useState(false);
  const [viewSettings, setViewSettings] = useState<ViewSettings>(() => {
    try {
      return normalizeViewSettings(JSON.parse(readScopedMirror(VIEW_SETTINGS_KEY) ?? '{}'));
    } catch (error) {
      ignoreCaughtError(
        'read document view settings',
        error,
        'unreadable view settings read as the defaults',
      );
      return normalizeViewSettings({});
    }
  });
  const [capsLock, setCapsLock] = useState(false);
  const [numLock, setNumLock] = useState(false);
  const [autoCorrectOptions, setAutoCorrectOptions] =
    useState<AutoCorrectOptions>(loadAutoCorrectOptions);
  const [userAutoText, setUserAutoText] = useState<Record<string, string>>(loadUserAutoText);
  const [undoLabels, setUndoLabels] = useState<string[]>([]);
  const autoCorrectRef = useRef(autoCorrectOptions);
  autoCorrectRef.current = autoCorrectOptions;
  const userAutoTextRef = useRef(userAutoText);
  userAutoTextRef.current = userAutoText;
  const extendRef = useRef<{ level: number; anchor: number }>({ level: -1, anchor: 0 });
  const lastEditPositionsRef = useRef<number[]>([]);
  const lastEditCycleRef = useRef(0);
  const rectRangesRef = useRef<EditingRange[]>([]);
  const lastEditRef = useRef<
    | { kind: 'text'; text: string; marks: never[] }
    | { kind: 'mark'; name: string; attrs: Record<string, unknown> }
    | null
  >(null);
  const undoGroupRef = useRef<{ label: string; at: number }>({ label: '', at: 0 });
  const [linksTab, setLinksTab] = useState<DocumentLinksTab | null>(null);
  const [shapesTab, setShapesTab] = useState<'shapes' | 'icons' | null>(null);
  const [smartArtOpen, setSmartArtOpen] = useState(false);
  const [chartOpen, setChartOpen] = useState(false);
  const [drawOpen, setDrawOpen] = useState(false);
  const [mailingsOpen, setMailingsOpen] = useState(false);
  const [headerFooterTab, setHeaderFooterTab] = useState<HeaderFooterTab | null>(null);
  const [textTab, setTextTab] = useState<DocumentTextTab | null>(null);
  const [symbolsTab, setSymbolsTab] = useState<DocumentSymbolsTab | null>(null);
  const [layoutTab, setLayoutTab] = useState<LayoutTab | null>(null);
  const [referencesTab, setReferencesTab] = useState<DocumentReferencesTab | null>(null);
  const [designTab, setDesignTab] = useState<DesignTab | null>(null);
  const [showMarks, setShowMarks] = useState(false);
  const [sortHeaderRow, setSortHeaderRow] = useState(false);
  // Transient content bars opened from toolbar actions (link/find pattern):
  // highlight palette, table grid picker, zoom slider.
  const [toolBar, setToolBar] = useState<
    'highlight' | 'colour' | 'table' | 'zoom' | 'font' | 'character-layout' | 'picture' | null
  >(null);
  const [customHighlight, setCustomHighlight] = useState('#ffff00');
  const [customColour, setCustomColour] = useState('#c00000');
  const [customFamily, setCustomFamily] = useState('');
  const [rubyDraft, setRubyDraft] = useState('');
  const [fitDraft, setFitDraft] = useState('');
  const [customSize, setCustomSize] = useState('');
  const [recentFamilies, setRecentFamilies] = useState<string[]>(() => {
    try {
      const raw = JSON.parse(readScopedMirror('dockflow-document-recent-fonts') ?? '[]');
      return Array.isArray(raw) ? raw.filter((v) => typeof v === 'string').slice(0, 5) : [];
    } catch (error) {
      ignoreCaughtError(
        'read document recent font families',
        error,
        'an unreadable recent-fonts list reads as empty',
      );
      return [];
    }
  });
  const [zoom, setZoom] = useState(() => {
    try {
      return clampZoom(Number(readScopedMirror(ZOOM_STORAGE_KEY)) || 100);
    } catch (error) {
      ignoreCaughtError(
        'read document zoom',
        error,
        'an unreadable saved zoom reads as 100 percent',
      );
      return 100;
    }
  });
  useEffect(() => {
    try {
      writeScopedMirror(ZOOM_STORAGE_KEY, String(zoom));
    } catch {
      // storage unavailable; zoom stays session-local
    }
  }, [zoom]);
  useEffect(() => {
    try {
      writeScopedMirror(VIEW_SETTINGS_KEY, JSON.stringify(viewSettings));
    } catch {
      // storage unavailable; view stays session-local
    }
    if (editorInstanceRef.current) {
      const readOnly =
        (viewSettings.mode === 'read' && !viewSettings.editInReadMode) ||
        viewSettings.mode === 'immersive' ||
        viewSettings.mode === 'focus';
      editorInstanceRef.current.setEditable(!readOnly);
    }
  }, [viewSettings]);
  const callbacks = useRef({ onChange, onCounts });
  // Style actions are defined below the editor; the WysiwygApi handed
  // to the panel delegates through this ref.
  const styleActionsRef = useRef<{
    applyParagraphStyle: (styleId: string) => void;
    applyCharacterStyle: (styleId: string | null) => void;
    clearDirectFormatting: () => void;
    clearStyleKeepingDirect: () => void;
    insertStyleSeparator: () => void;
    currentParagraphStyleId: () => string;
    captureFormatting: () => CapturedFormatting;
  } | null>(null);
  callbacks.current = { onChange, onCounts };
  // Editor instance for editorProps handlers (Ctrl+click link follow).
  const editorInstanceRef = useRef<Editor | null>(null);

  const editor = useWysiwygEditorInstance({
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
  });
  editorInstanceRef.current = editor;

  const { applyChangeCase, toggleShowMarks } = useWysiwygEditorEffects({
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
  });

  const {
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
  } = useWysiwygStyleActions({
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
  });

  // Formatting tools = focused target of the global toolbar. Checked
  // state follows the selection; the table group appears inside tables.
  const focusActions: ToolbarAction[] = editor
    ? (() => {
        const chain = () => editor.chain().focus();
        const currentStyleId = currentParagraphStyleId();
        const stylesInUseSet = stylesInUse(editor.getJSON(), catalogue);
        const currentCharacterStyleId = normalizeStyleId(
          editor.getAttributes('characterStyle').styleId,
          'character',
          catalogue,
        );
        return [
          buildWysiwygStyleAction({
            editor,
            t,
            catalogue,
            currentStyleId,
            stylesInUseSet,
            currentCharacterStyleId,
            applyParagraphStyle,
            applyCharacterStyle,
            clearStyle,
            clearDirectFormatting,
            clearStyleKeepingDirect,
            insertStyleSeparator,
            selectStyleInstances,
          }),
          (() => {
            const format = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
            const apply = (patch: Partial<typeof format>) => {
              const next = normalizeCharacterFormat({ ...format, ...patch });
              if (isEmptyCharacterFormat(next)) chain().unsetMark('characterFormat').run();
              else chain().setMark('characterFormat', next).run();
            };
            const applyFamily = (family: string | null) => {
              apply({ fontFamily: family });
              if (family) {
                setRecentFamilies((recent) => {
                  const next = [family, ...recent.filter((f) => f !== family)].slice(0, 5);
                  try {
                    writeScopedMirror('dockflow-document-recent-fonts', JSON.stringify(next));
                  } catch {
                    // storage unavailable; recents stay session-local
                  }
                  return next;
                });
              }
            };
            const familyItem = (family: string, group: string) => ({
              id: `document.font-family.${group}.${family}`,
              label: family,
              checked: format.fontFamily === family,
              onSelect: () => applyFamily(family),
            });
            return {
              id: 'document.font-family',
              label: `${t('document.fontFamily', 'Font')}: ${format.fontFamily ?? t('document.fontDefault', 'Default')}`,
              separatorBefore: true,
              submenu: [
                {
                  id: 'document.font-family.default',
                  label: t('document.fontDefault', 'Default'),
                  checked: !format.fontFamily,
                  onSelect: () => applyFamily(null),
                },
                ...recentFamilies.map((family) => ({
                  ...familyItem(family, 'recent'),
                  separatorBefore: family === recentFamilies[0],
                })),
                ...FONT_FAMILIES.map((font) => ({
                  ...familyItem(font.name, font.kind),
                  separatorBefore: font.name === FONT_FAMILIES[0]?.name,
                })),
                {
                  id: 'document.font-family.custom',
                  label: t('document.fontCustom', 'Custom font / size…'),
                  separatorBefore: true,
                  onSelect: () => {
                    setCustomFamily(format.fontFamily ?? '');
                    setCustomSize(format.fontSizePt ? String(format.fontSizePt) : '');
                    setToolBar((open) => (open === 'font' ? null : 'font'));
                  },
                },
              ],
            };
          })(),
          (() => {
            const format = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
            const applySize = (size: number | null) => {
              const next = normalizeCharacterFormat({ ...format, fontSizePt: size });
              if (isEmptyCharacterFormat(next)) chain().unsetMark('characterFormat').run();
              else chain().setMark('characterFormat', next).run();
            };
            return {
              id: 'document.font-size',
              label: `${t('document.fontSize', 'Font size')}: ${format.fontSizePt ?? pageSetup.fontSizePt}pt`,
              submenu: [
                {
                  id: 'document.font-size.default',
                  label: `${t('document.fontDefault', 'Default')} (${pageSetup.fontSizePt}pt)`,
                  checked: !format.fontSizePt,
                  onSelect: () => applySize(null),
                },
                ...FONT_SIZES_PT.map((size) => ({
                  id: `document.font-size.${size}`,
                  label: `${size}pt`,
                  separatorBefore: size === FONT_SIZES_PT[0],
                  checked: format.fontSizePt === size,
                  onSelect: () => applySize(size),
                })),
                {
                  id: 'document.font-grow',
                  label: t('document.fontGrow', 'Grow font'),
                  shortcut: '⌃]',
                  separatorBefore: true,
                  onSelect: () =>
                    applySize(growFontSize(format.fontSizePt ?? pageSetup.fontSizePt, 1)),
                },
                {
                  id: 'document.font-shrink',
                  label: t('document.fontShrink', 'Shrink font'),
                  shortcut: '⌃[',
                  onSelect: () =>
                    applySize(growFontSize(format.fontSizePt ?? pageSetup.fontSizePt, -1)),
                },
              ],
            };
          })(),
          {
            id: 'document.bold',
            label: t('document.bold', 'Bold'),
            icon: toolbarAnimatedIcon(BoldIcon),
            shortcut: '⌘B',
            checked: editor.isActive('bold'),
            separatorBefore: true,
            onSelect: () => chain().toggleBold().run(),
          },
          {
            id: 'document.italic',
            label: t('document.italic', 'Italic'),
            icon: toolbarAnimatedIcon(ItalicIcon),
            shortcut: '⌘I',
            checked: editor.isActive('italic'),
            onSelect: () => chain().toggleItalic().run(),
          },
          ...buildWysiwygFocusActionsFormatting({
            t,
            editor,
            setToolBar,
            setCustomHighlight,
            setRubyDraft,
            setFitDraft,
            applyChangeCase,
            chain,
          }),
          ...buildWysiwygFocusActionsStructure({
            t,
            editor,
            reviewTab,
            setReviewTab,
            accessibilityOpen,
            setAccessibilityOpen,
            printOpen,
            setPrintOpen,
            backstageOpen,
            setBackstageOpen,
            linksTab,
            setLinksTab,
            layoutTab,
            setLayoutTab,
            showMarks,
            sortHeaderRow,
            setSortHeaderRow,
            toolBar,
            setToolBar,
            toggleShowMarks,
            sortBlocks,
            chain,
          }),
          ...buildWysiwygFocusActionsInsertView({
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
          }),
        ];
      })()
    : [];
  useToolbarFocus(
    editor
      ? {
          panelId,
          key: `document-text:${panelId}`,
          type: 'editor',
          label: t('document.text', 'Text'),
          actions: focusActions,
        }
      : null,
  );

  if (!editor) return null;
  const chain = () => editor.chain().focus();
  const viewEntries = outlineEntries(editor.getJSON());
  const viewStatus = statusStats({
    entries: viewEntries,
    language: 'en-GB',
    trackChanges: readScopedMirror(TRACK_CHANGES_KEY) === '1',
    capsLock,
    numLock,
  });
  const immersive = immersiveTransform(
    viewEntries.map((e) => e.text).join('\n'),
    viewSettings.immersive,
  );
  const pageDark =
    viewSettings.pageDark ||
    viewSettings.immersive.pageColour === 'dark' ||
    viewSettings.immersive.pageColour === 'contrast';
  const pageBackground =
    viewSettings.mode === 'immersive' && viewSettings.immersive.pageColour === 'sepia'
      ? '#f4ecd8'
      : pageDark
        ? '#16181d'
        : undefined;
  const pageColour = pageDark
    ? '#e8e8e8'
    : viewSettings.immersive.pageColour === 'sepia' && viewSettings.mode === 'immersive'
      ? '#3b2f1d'
      : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <WysiwygEditorBars
        {...{
          pageSetup,
          onPageSetup,
          documentTitle,
          customStyles,
          effectiveStyles,
          t,
          editor,
          findMode,
          setFindMode,
          editingOpen,
          setEditingOpen,
          dictateOpen,
          setDictateOpen,
          editorPaneOpen,
          setEditorPaneOpen,
          reviewTab,
          setReviewTab,
          insertOpen,
          setInsertOpen,
          fieldsOpen,
          setFieldsOpen,
          contentControlsOpen,
          setContentControlsOpen,
          fieldsSettings,
          setFieldsSettings,
          viewOpen,
          setViewOpen,
          accessibilityOpen,
          setAccessibilityOpen,
          printOpen,
          setPrintOpen,
          shortcutsOpen,
          setShortcutsOpen,
          backstageOpen,
          setBackstageOpen,
          extraBar,
          setExtraBar,
          openExtraBar,
          keytipsOpen,
          viewSettings,
          setViewSettings,
          autoCorrectOptions,
          setAutoCorrectOptions,
          userAutoText,
          setUserAutoText,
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
          layoutTab,
          setLayoutTab,
          referencesTab,
          setReferencesTab,
          designTab,
          setDesignTab,
          toolBar,
          setToolBar,
          customHighlight,
          setCustomHighlight,
          customColour,
          setCustomColour,
          customFamily,
          setCustomFamily,
          rubyDraft,
          setRubyDraft,
          fitDraft,
          setFitDraft,
          customSize,
          setCustomSize,
          zoom,
          setZoom,
          runShortcut,
          chain,
          viewStatus,
        }}
      />
      <WysiwygEditorPage
        {...{
          pageSetup,
          documentTitle,
          design,
          t,
          editor,
          setEditorPaneOpen,
          setReviewTab,
          setAccessibilityOpen,
          setPrintOpen,
          viewSettings,
          setViewSettings,
          setCapsLock,
          setNumLock,
          showMarks,
          setToolBar,
          zoom,
          setZoom,
          viewEntries,
          viewStatus,
          immersive,
          pageBackground,
          pageColour,
        }}
      />
    </div>
  );
}
