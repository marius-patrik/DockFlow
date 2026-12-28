import { CharacterCount } from '@tiptap/extension-character-count';
import { Highlight } from '@tiptap/extension-highlight';
import { TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { TaskItem } from '@tiptap/extension-task-item';
import { TaskList } from '@tiptap/extension-task-list';
import { TextAlign } from '@tiptap/extension-text-align';
import { Typography } from '@tiptap/extension-typography';
import { TextSelection } from '@tiptap/pm/state';
import { type Editor, useEditor } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';
import { BoldIcon, ItalicIcon } from 'lucide-animated';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookmarkNode } from '@/components/document/bookmark-extension';
import { DocumentChartNode } from '@/components/document/chart-extension';
import {
  ContentControlNode,
  ContentControlProtectionExtension,
} from '@/components/document/content-control-extension';
import type { DesignTab } from '@/components/document/DocumentDesignBar';
import { type FieldsSettings, loadFieldsSettings } from '@/components/document/DocumentFieldsBar';
import {
  type DocumentFindMode,
  FindHighlightExtension,
} from '@/components/document/DocumentFindBar';
import type { HeaderFooterTab } from '@/components/document/DocumentHeaderFooterBar';
import type { LayoutTab } from '@/components/document/DocumentLayoutBar';
import { type DocumentLinksTab, followDocumentLink } from '@/components/document/DocumentLinksBar';
import { preparePictureNode } from '@/components/document/DocumentPictureBar';
import type { DocumentReferencesTab } from '@/components/document/DocumentReferencesBar';
import { REVIEW_AUTHOR_KEY, TRACK_CHANGES_KEY } from '@/components/document/DocumentReviewBar';
import type { DocumentSymbolsTab } from '@/components/document/DocumentSymbolsBar';
import type { DocumentTextTab } from '@/components/document/DocumentTextBar';
import { VIEW_SETTINGS_KEY } from '@/components/document/DocumentViewBar';
import {
  EditingHighlightExtension,
  type EditingRange,
  loadAutoCorrectOptions,
  loadUserAutoText,
} from '@/components/document/document-editing';
import { DocumentDrawingNode } from '@/components/document/drawing-extension';
import { EquationNode } from '@/components/document/equation-extension';
import { FieldNode } from '@/components/document/field-extension';
import { DocumentLink } from '@/components/document/link-extension';
import { PictureImage } from '@/components/document/picture-extension';
import { REFERENCE_NODES } from '@/components/document/references-extension';
import { CommentMark, RevisionMark } from '@/components/document/review-extension';
import { SectionBreakNode } from '@/components/document/section-break-extension';
import { DocumentShapeNode } from '@/components/document/shape-extension';
import { DocumentSmartArtNode } from '@/components/document/smartart-extension';
import { ArrangeTable } from '@/components/document/table-extension';
import { DocumentTextBoxNode } from '@/components/document/text-object-extension';
import { toolbarAnimatedIcon } from '@/components/pdf/animated-icon';
import type { PageSetup } from '@/lib/document';
import {
  type AutoCorrectOptions,
  autoCorrectBeforeCursor,
  paragraphRangeAt,
  sentenceRangeAt,
  wordRangeAt,
} from '@/lib/document/autocorrect';
import {
  FONT_FAMILIES,
  FONT_SIZES_PT,
  growFontSize,
  isEmptyCharacterFormat,
  normalizeCharacterFormat,
} from '@/lib/document/character-format';
import { designStyleOverrides, normalizeDocumentDesign } from '@/lib/document/design';
import { visibleStyles } from '@/lib/document/style-sets/visible-styles';
import {
  type CapturedFormatting,
  type DocumentStyle,
  documentStyle,
  normalizeStyleId,
  styleCatalogue,
  stylesInUse,
} from '@/lib/document/styles';
import {
  immersiveTransform,
  normalizeViewSettings,
  outlineEntries,
  statusStats,
  type ViewSettings,
} from '@/lib/document/view';
import type { ToolbarAction } from '@/lib/toolbar';
import { useToolbarFocus } from '@/lib/toolbar-focus';
import { useTRPCClient } from '@/lib/trpc';
import { WysiwygEditorBars } from './WysiwygEditorBars';
import { WysiwygEditorPage } from './WysiwygEditorPage';
import { useWysiwygEditorEffects } from './wysiwyg-editor-effects';
import {
  AllCaps,
  CharacterFormatMark,
  CharacterStyleMark,
  clampZoom,
  DoubleStrike,
  FormattingMarksExtension,
  HiddenText,
  ListFormatExtension,
  ParagraphFormatExtension,
  SmallCaps,
  StyleInstancesExtension,
  SubscriptMark,
  SuperscriptMark,
  TextColour,
  ZOOM_STORAGE_KEY,
} from './wysiwyg-extensions';
import { buildWysiwygFocusActionsFormatting } from './wysiwyg-focus-actions-formatting';
import { buildWysiwygFocusActionsInsertView } from './wysiwyg-focus-actions-insert-view';
import { buildWysiwygFocusActionsStructure } from './wysiwyg-focus-actions-structure';
import { useWysiwygStyleActions } from './wysiwyg-style-actions';
import './document.css';

/**
 * Tiptap WYSIWYG editor: formatting tools register as the focused
 * target of the global toolbar (docs/plans/global-toolbar.md) — no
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
  const trpcClient = useTRPCClient();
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
      return normalizeViewSettings(JSON.parse(localStorage.getItem(VIEW_SETTINGS_KEY) ?? '{}'));
    } catch {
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
      const raw = JSON.parse(localStorage.getItem('dockflow-document-recent-fonts') ?? '[]');
      return Array.isArray(raw) ? raw.filter((v) => typeof v === 'string').slice(0, 5) : [];
    } catch {
      return [];
    }
  });
  const [zoom, setZoom] = useState(() => {
    try {
      return clampZoom(Number(localStorage.getItem(ZOOM_STORAGE_KEY)) || 100);
    } catch {
      return 100;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(ZOOM_STORAGE_KEY, String(zoom));
    } catch {
      // storage unavailable; zoom stays session-local
    }
  }, [zoom]);
  useEffect(() => {
    try {
      localStorage.setItem(VIEW_SETTINGS_KEY, JSON.stringify(viewSettings));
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

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4, 5, 6] },
        // DocumentLink below adds the ScreenTip title attribute.
        link: false,
      }),
      DocumentLink.configure({ openOnClick: false, autolink: true, linkOnPaste: true }),
      BookmarkNode,
      EquationNode,
      FieldNode,
      ContentControlNode,
      ContentControlProtectionExtension,
      SectionBreakNode,
      CommentMark,
      RevisionMark,
      ...REFERENCE_NODES,
      Highlight.configure({ multicolor: true }),
      DoubleStrike,
      SubscriptMark,
      SuperscriptMark,
      TextColour,
      CharacterStyleMark,
      CharacterFormatMark,
      AllCaps,
      SmallCaps,
      HiddenText,
      ParagraphFormatExtension,
      FormattingMarksExtension,
      StyleInstancesExtension,
      FindHighlightExtension,
      EditingHighlightExtension,
      ListFormatExtension,
      PictureImage.configure({ allowBase64: true }),
      DocumentShapeNode,
      DocumentDrawingNode,
      DocumentSmartArtNode,
      DocumentChartNode,
      DocumentTextBoxNode,
      ArrangeTable.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      TaskList,
      TaskItem.configure({ nested: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Typography,
      CharacterCount,
    ],
    content: (initialDoc as never) ?? { type: 'doc', content: [{ type: 'paragraph' }] },
    editorProps: {
      // AutoCorrect as you type: on a word-boundary trigger, correct
      // the completed word (capitalisation, replacements, math).
      handleTextInput: (view, from, to, text) => {
        // Track changes (§9): inserted text carries a revision mark.
        if (localStorage.getItem(TRACK_CHANGES_KEY) === '1' && from === to) {
          const mark = view.state.schema.marks.revision?.create({
            id: `rev-${Date.now().toString(36)}`,
            kind: 'insert',
            author: localStorage.getItem(REVIEW_AUTHOR_KEY) ?? '',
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
            const node = await preparePictureNode(trpcClientRef.current, file).catch(() => null);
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
            const node = await preparePictureNode(trpcClientRef.current, file).catch(() => null);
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
        const styleLabel = editor.isActive('codeBlock')
          ? t('document.codeBlock', 'Code block')
          : (documentStyle(currentStyleId, catalogue)?.name ??
            t('document.paragraph', 'Paragraph'));
        const styleShortcuts: Record<string, string> = {
          'heading-1': '⌃⌥1',
          'heading-2': '⌃⌥2',
          'heading-3': '⌃⌥3',
          normal: '⌃⇧N',
        };
        return [
          {
            id: 'document.style',
            label: `${t('document.style', 'Style')}: ${styleLabel}`,
            submenu: [
              // Quick Styles gallery: paragraph styles first, then
              // character styles, then style commands.
              ...visibleStyles(catalogue, 'gallery', stylesInUseSet)
                .filter((style) => style.kind === 'paragraph')
                .map((style) => ({
                  id: `document.style.${style.id}`,
                  label: style.name,
                  shortcut: style.shortcut ?? styleShortcuts[style.id],
                  checked:
                    currentStyleId === style.id &&
                    !editor.isActive('blockquote') &&
                    !editor.isActive('codeBlock'),
                  onSelect: () => applyParagraphStyle(style.id),
                })),
              {
                id: 'document.style.blockquote',
                label: t('document.blockQuote', 'Block quote'),
                separatorBefore: true,
                checked: editor.isActive('blockquote'),
                onSelect: () => chain().toggleBlockquote().run(),
              },
              {
                id: 'document.style.code',
                label: t('document.codeBlock', 'Code block'),
                checked: editor.isActive('codeBlock'),
                onSelect: () => chain().toggleCodeBlock().run(),
              },
              ...visibleStyles(catalogue, 'gallery', stylesInUseSet)
                .filter((style) => style.kind === 'character')
                .map((style, index) => ({
                  id: `document.character-style.${style.id}`,
                  label: `${t('document.characterStyle', 'Character')}: ${style.name}`,
                  separatorBefore: index === 0,
                  checked: currentCharacterStyleId === style.id,
                  onSelect: () => applyCharacterStyle(style.id),
                })),
              {
                id: 'document.character-style.none',
                label: t('document.noCharacterStyle', 'No character style'),
                checked: currentCharacterStyleId === null,
                onSelect: () => applyCharacterStyle(null),
              },
              {
                id: 'document.style.clear',
                label: t('document.clearStyle', 'Clear style (Normal reset)'),
                separatorBefore: true,
                onSelect: () => clearStyle(),
              },
              {
                id: 'document.style.clear-direct',
                label: t('document.clearDirectFormatting', 'Clear direct formatting (keep style)'),
                onSelect: () => clearDirectFormatting(),
              },
              {
                id: 'document.style.clear-keep-direct',
                label: t('document.clearStyleKeepDirect', 'Clear style (keep direct formatting)'),
                onSelect: () => clearStyleKeepingDirect(),
              },
              {
                id: 'document.style.separator',
                label: t('document.styleSeparator', 'Style separator'),
                shortcut: '⌃⌥⏎',
                onSelect: () => insertStyleSeparator(),
              },
              {
                id: 'document.style.select-instances',
                label: t('document.selectStyleInstances', 'Select all instances of this style'),
                onSelect: () => selectStyleInstances(),
              },
            ],
          },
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
                    localStorage.setItem('dockflow-document-recent-fonts', JSON.stringify(next));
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
    trackChanges: localStorage.getItem(TRACK_CHANGES_KEY) === '1',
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
