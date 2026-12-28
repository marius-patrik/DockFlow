import { CharacterCount } from '@tiptap/extension-character-count';
import { Highlight } from '@tiptap/extension-highlight';
import { TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { TaskItem } from '@tiptap/extension-task-item';
import { TaskList } from '@tiptap/extension-task-list';
import { TextAlign } from '@tiptap/extension-text-align';
import { Typography } from '@tiptap/extension-typography';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { type Editor, EditorContent, Extension, Mark, useEditor } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';
import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  BoldIcon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  MessageSquareIcon,
  RedoIcon,
  UnderlineIcon,
  UndoIcon,
  XIcon,
} from 'lucide-animated';
import {
  AlignJustify,
  ArrowDownAZ,
  Baseline,
  CaseSensitive,
  Code,
  Eraser,
  FilePlus2,
  Highlighter,
  ImagePlus,
  ListChecks,
  ListIndentDecrease,
  ListIndentIncrease,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Strikethrough,
  Subscript,
  Superscript,
  Table as TableIcon,
  ZoomIn,
} from 'lucide-react';
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { HexColorPicker } from 'react-colorful';
import { useTranslation } from 'react-i18next';
import { BookmarkNode } from '@/components/document/bookmark-extension';
import { DocumentChartNode } from '@/components/document/chart-extension';
import {
  ContentControlNode,
  ContentControlProtectionExtension,
} from '@/components/document/content-control-extension';
import { DocumentAccessibilityBar } from '@/components/document/DocumentAccessibilityBar';
import { DocumentBackstageBar } from '@/components/document/DocumentBackstageBar';
import { DocumentChartBar } from '@/components/document/DocumentChartBar';
import {
  applyContentControlDesign,
  DocumentContentControlsBar,
  loadContentControlsSettings,
} from '@/components/document/DocumentContentControlsBar';
import { type DesignTab, DocumentDesignBar } from '@/components/document/DocumentDesignBar';
import { DocumentCollaborationBar } from '@/components/document/DocumentCollaborationBar';
import { DocumentCoreEditingBar } from '@/components/document/DocumentCoreEditingBar';
import { DocumentFormatsBar } from '@/components/document/DocumentFormatsBar';
import { DocumentDictateBar } from '@/components/document/DocumentDictateBar';
import { DocumentDrawBar } from '@/components/document/DocumentDrawBar';
import { DocumentEditingBar } from '@/components/document/DocumentEditingBar';
import { DocumentEditorBar } from '@/components/document/DocumentEditorBar';
import {
  applyFieldDisplay,
  DocumentFieldsBar,
  type FieldsSettings,
  loadFieldsSettings,
  navigateField,
  saveFieldsSettings,
  setSelectedFieldLocked,
  unlinkSelectedField,
  updateAllEditorFields,
} from '@/components/document/DocumentFieldsBar';
import {
  DocumentFindBar,
  type DocumentFindMode,
  FindHighlightExtension,
  findEditorMatches,
} from '@/components/document/DocumentFindBar';
import {
  DocumentHeaderFooterBar,
  type HeaderFooterTab,
} from '@/components/document/DocumentHeaderFooterBar';
import {
  DocumentInsertBar,
  insertBlankPage,
  insertPageBreak,
} from '@/components/document/DocumentInsertBar';
import { DocumentLayoutBar, type LayoutTab } from '@/components/document/DocumentLayoutBar';
import {
  DocumentLinksBar,
  type DocumentLinksTab,
  followDocumentLink,
} from '@/components/document/DocumentLinksBar';
import { DocumentMailingsBar } from '@/components/document/DocumentMailingsBar';
import { DocumentPictureBar, preparePictureNode } from '@/components/document/DocumentPictureBar';
import { DocumentPrintBar } from '@/components/document/DocumentPrintBar';
import { DocumentShortcutsBar } from '@/components/document/DocumentShortcutsBar';
import {
  DocumentReferencesBar,
  type DocumentReferencesTab,
} from '@/components/document/DocumentReferencesBar';
import { DocumentMacrosBar } from '@/components/document/DocumentMacrosBar';
import {
  DocumentReferencesBar,
  type DocumentReferencesTab,
} from '@/components/document/DocumentReferencesBar';
import {
  DocumentReviewBar,
  REVIEW_AUTHOR_KEY,
  TRACK_CHANGES_KEY,
} from '@/components/document/DocumentReviewBar';
import { DocumentShapesBar } from '@/components/document/DocumentShapesBar';
import { DocumentShortcutsBar } from '@/components/document/DocumentShortcutsBar';
import {
  DocumentShortcutsBar,
  loadShortcutAssignments,
} from '@/components/document/DocumentShortcutsBar';
import { DocumentSmartArtBar } from '@/components/document/DocumentSmartArtBar';
import {
  DocumentSymbolsBar,
  type DocumentSymbolsTab,
} from '@/components/document/DocumentSymbolsBar';
import { DocumentTableBar } from '@/components/document/DocumentTableBar';
import { DocumentTextBar, type DocumentTextTab } from '@/components/document/DocumentTextBar';
import { DocumentVerificationBar } from '@/components/document/DocumentVerificationBar';
import { DocumentViewBar, VIEW_SETTINGS_KEY } from '@/components/document/DocumentViewBar';
import {
  autoFormatDocument,
  EditingHighlightExtension,
  type EditingRange,
  loadAutoCorrectOptions,
  loadUserAutoText,
  saveAutoCorrectOptions,
  saveUserAutoText,
  selectAllObjects,
  selectSimilarFormatting,
  setEditingHighlight,
} from '@/components/document/document-editing';
import { runDocumentShortcut } from '@/components/document/document-shortcut-actions';
import { DocumentDrawingNode } from '@/components/document/drawing-extension';
import { EquationNode } from '@/components/document/equation-extension';
import { FieldNode } from '@/components/document/field-extension';
import { REFERENCE_NODES } from '@/components/document/references-extension';
import { DocumentLink } from '@/components/document/link-extension';
import { PictureImage } from '@/components/document/picture-extension';
import { REFERENCE_NODES } from '@/components/document/references-extension';
import { CommentMark, RevisionMark } from '@/components/document/review-extension';
import { SectionBreakNode } from '@/components/document/section-break-extension';
import { DocumentShapeNode } from '@/components/document/shape-extension';
import { DocumentSmartArtNode } from '@/components/document/smartart-extension';
import { ArrangeTable } from '@/components/document/table-extension';
import { DocumentTextBoxNode } from '@/components/document/text-object-extension';
import { NumericInput, OptionalNumericInput } from '@/components/NumericInput';
import { HoverAnimatedIcon, toolbarAnimatedIcon } from '@/components/pdf/animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import type { PageSetup } from '@/lib/document';
import {
  type AutoCorrectOptions,
  autoCorrectBeforeCursor,
  EXTEND_LEVELS,
  expandAutoText,
  extendRangeAt,
  paragraphRangeAt,
  sentenceRangeAt,
  wordRangeAt,
} from '@/lib/document/autocorrect';
import { type ChangeCaseMode, changeCase } from '@/lib/document/change-case';
import {
  characterFormatStyle,
  ENCLOSE_SHAPES,
  type EncloseShape,
  FIT_TEXT_WIDTHS_CM,
  FONT_FAMILIES,
  FONT_SIZES_PT,
  growFontSize,
  isEmptyCharacterFormat,
  LIGATURE_MODES,
  type LigatureMode,
  normalizeCharacterFormat,
  RUBY_ALIGNS,
  RUN_LANGUAGES,
  type RubyAlign,
  TEXT_EFFECTS,
  type TextEffect,
  UNDERLINE_STYLES,
  type UnderlineStyle,
} from '@/lib/document/character-format';
import {
  borderArtGlyph,
  designCssVariables,
  designStyleOverrides,
  normalizeDocumentDesign,
  pageBackgroundCss,
  pageBorderCss,
} from '@/lib/document/design';
import { DEFAULT_FIND_OPTIONS } from '@/lib/document/find-replace';
import { headerFooterConfig, resolveHeaderFooter } from '@/lib/document/header-footer';
import {
  DOCUMENT_SHORTCUTS,
  effectiveBinding,
  keytipsFor,
  lastEditCycleTarget,
  matchShortcut,
  mergedShortcutOverrides,
  SHORTCUT_CATEGORIES,
  shortcutById,
  bindingFromKeyboardEvent,
  normalizeBinding,
  resolveAssignments,
} from '@/lib/document/keyboard-shortcuts';
import { resolveLayout } from '@/lib/document/layout';
import {
  BULLET_STYLES,
  BULLET_SYMBOLS,
  listFormatStyle,
  NUMBER_FORMATS,
  normalizeListFormat,
} from '@/lib/document/list-format';
import { levelMarker, MULTILEVEL_GALLERY } from '@/lib/document/lists';
import {
  ADD_SPACE_AFTER_PT,
  ADD_SPACE_BEFORE_PT,
  BORDER_PRESETS,
  BORDER_STYLES,
  BORDER_WIDTHS_PT,
  FIRST_LINE_INDENT_CM,
  INDENT_PRESETS_CM,
  LINE_SPACING_MULTIPLES,
  MAX_INDENT_LEVEL,
  normalizeParagraphFormat,
  OUTLINE_LEVELS,
  type ParagraphFormat,
  paragraphFormatStyle,
  SHADING_COLOURS,
  SPACE_PRESETS_PT,
  TAB_LEADERS,
  TAB_STOP_ALIGNMENTS,
  TAB_STOP_PRESETS_CM,
  type TabLeader,
  type TabStopAlignment,
} from '@/lib/document/paragraph-format';
import {
  SORT_KEY_TYPES,
  type SortDirection,
  type SortKeyType,
  sortIndices,
} from '@/lib/document/sort-paragraphs';
import { linkedStyleForSelection } from '@/lib/document/style-sets/linked-style-for-selection';
import { nextStyleId } from '@/lib/document/style-sets/next-style-id';
import { visibleStyles } from '@/lib/document/style-sets/visible-styles';
import {
  type CapturedFormatting,
  characterStyleCss,
  customStyleCssRules,
  type DocumentStyle,
  documentStyle,
  headingStyleId,
  isUserStyleId,
  normalizeStyleId,
  paragraphStyleCss,
  styleCatalogue,
  styleShortcutMatches,
  stylesInUse,
} from '@/lib/document/styles';
import {
  immersiveTransform,
  normalizeViewSettings,
  outlineEntries,
  rulerTicks,
  statusStats,
  VIEW_MODES,
  type ViewSettings,
} from '@/lib/document/view';
import { bindingFromEvent, getBindingOverrides, registerCommand } from '@/lib/keybindings';
import type { ToolbarAction } from '@/lib/toolbar';
import { useToolbarFocus } from '@/lib/toolbar-focus';
import { useTRPCClient } from '@/lib/trpc';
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

const PAPER_WIDTH_CM: Record<PageSetup['paper'], number> = {
  a4: 21,
  'us-letter': 21.6,
  a5: 14.8,
  a3: 29.7,
};

/** Word's standard text-highlight palette (name, hex). */
const HIGHLIGHT_COLOURS: Array<[string, string]> = [
  ['Yellow', '#ffff00'],
  ['Bright green', '#00ff00'],
  ['Turquoise', '#00ffff'],
  ['Pink', '#ff00ff'],
  ['Blue', '#0000ff'],
  ['Red', '#ff0000'],
  ['Dark blue', '#000080'],
  ['Teal', '#008080'],
  ['Green', '#008000'],
  ['Violet', '#800080'],
  ['Dark red', '#800000'],
  ['Dark yellow', '#808000'],
  ['Gray-50%', '#808080'],
  ['Gray-25%', '#c0c0c0'],
  ['Black', '#000000'],
];

/** Menu icon that is just a colour swatch (highlight palette entries). */
const swatchIcons = new Map<string, ({ className }: { className?: string }) => ReactNode>();
function swatchIcon(colour: string) {
  let icon = swatchIcons.get(colour);
  if (!icon) {
    icon = ({ className }: { className?: string }) => (
      <span
        className={className}
        style={{
          display: 'inline-block',
          background: colour,
          border: '1px solid rgb(0 0 0 / 0.25)',
          borderRadius: 2,
        }}
      />
    );
    swatchIcons.set(colour, icon);
  }
  return icon;
}

function DoubleStrikeIcon({ className }: { className?: string }) {
  return (
    <span
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '0.85em',
        fontWeight: 600,
        textDecorationLine: 'line-through',
        textDecorationStyle: 'double',
      }}
    >
      S
    </span>
  );
}

/**
 * Double strikethrough: a distinct mark from StarterKit's single
 * `strike` (the two replace each other in the toolbar actions, as in
 * Word). Serialises as <s data-double-strike>; document.css renders
 * the double line. The Typst serializer does not know this mark yet.
 */
const DoubleStrike = Mark.create({
  name: 'doubleStrike',
  parseHTML() {
    return [{ tag: 's[data-double-strike]' }, { tag: 'span[data-double-strike]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['s', { ...HTMLAttributes, 'data-double-strike': '' }, 0];
  },
});

/** Subscript (Word Ctrl+=): <sub>, replaces superscript. */
const SubscriptMark = Mark.create({
  name: 'subscript',
  excludes: 'superscript',
  parseHTML() {
    return [{ tag: 'sub' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['sub', HTMLAttributes, 0];
  },
  addKeyboardShortcuts() {
    return { 'Mod-=': () => this.editor.commands.toggleMark('subscript') };
  },
});

/** Superscript (Word Ctrl+Shift+=): <sup>, replaces subscript. */
const SuperscriptMark = Mark.create({
  name: 'superscript',
  excludes: 'subscript',
  parseHTML() {
    return [{ tag: 'sup' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['sup', HTMLAttributes, 0];
  },
  addKeyboardShortcuts() {
    return { 'Mod-Shift-=': () => this.editor.commands.toggleMark('superscript') };
  },
});

/** Font colour (Word Font Color): span with inline colour. */
const TextColour = Mark.create({
  name: 'textColour',
  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (element) => element.style.color || null,
        renderHTML: (attributes) =>
          attributes.color ? { style: `color: ${attributes.color}` } : {},
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[style*="color"]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', HTMLAttributes, 0];
  },
});

/** Character style (Word Home > Styles): named style on a run, stored
 * as a mark so direct formatting layered inside it wins. Rendering is
 * the resolved style CSS; data attr carries the id through HTML. */
const CharacterStyleMark = Mark.create({
  name: 'characterStyle',
  addAttributes() {
    return {
      styleId: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const raw = element.getAttribute('data-character-style');
          return normalizeStyleId(raw, 'character') ?? (isUserStyleId(raw) ? raw : null);
        },
        renderHTML: (attributes: Record<string, unknown>) => {
          const raw = attributes.styleId;
          const styleId = normalizeStyleId(raw, 'character') ?? (isUserStyleId(raw) ? raw : null);
          if (!styleId) return {};
          const css = characterStyleCss(styleId);
          return css
            ? { 'data-character-style': styleId, style: css }
            : { 'data-character-style': styleId };
        },
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-character-style]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', HTMLAttributes, 0];
  },
});

/** All caps / small caps / hidden text (Word Font dialog effects). */
function capsMark(name: string, dataAttr: string, shortcut: string) {
  return Mark.create({
    name,
    parseHTML() {
      return [{ tag: `span[${dataAttr}]` }];
    },
    renderHTML({ HTMLAttributes }) {
      return ['span', { ...HTMLAttributes, [dataAttr]: '' }, 0];
    },
    addKeyboardShortcuts() {
      return { [shortcut]: () => this.editor.commands.toggleMark(name) };
    },
  });
}
/**
 * Character format (Word Home > Font): run-level font family/size and
 * underline style/colour. Data attrs carry values through HTML; one
 * inline style renders them. Ctrl+] / Ctrl+[ grow/shrink like Word.
 */
const CharacterFormatMark = Mark.create({
  name: 'characterFormat',
  addAttributes() {
    return Object.fromEntries(
      [
        'fontFamily',
        'fontSizePt',
        'underlineStyle',
        'underlineColor',
        'scalePercent',
        'spacingPt',
        'positionPt',
        'kerningPt',
        'textEffect',
        'effectColor',
        'shadingColor',
        'borderColor',
        'ligatures',
        'numberForm',
        'numberSpacing',
        'stylisticSet',
        'contextualAlternates',
        'language',
        'enclose',
        'encloseStyle',
        'rubyText',
        'rubyAlign',
        'fitTextWidthCm',
        'eastAsianLayout',
      ].map((name) => [name, { default: null }]),
    );
  },
  parseHTML() {
    return [
      {
        tag: 'span[data-character-format]',
        getAttrs: (element) => {
          const el = element as HTMLElement;
          const num = (attr: string) => {
            const value = el.getAttribute(attr);
            return value === null ? null : Number(value);
          };
          return normalizeCharacterFormat({
            fontFamily: el.getAttribute('data-font-family'),
            fontSizePt: num('data-font-size-pt'),
            underlineStyle: el.getAttribute('data-underline-style'),
            underlineColor: el.getAttribute('data-underline-color'),
            scalePercent: num('data-scale-percent'),
            spacingPt: num('data-spacing-pt'),
            positionPt: num('data-position-pt'),
            kerningPt: num('data-kerning-pt'),
            textEffect: el.getAttribute('data-text-effect'),
            effectColor: el.getAttribute('data-effect-color'),
            shadingColor: el.getAttribute('data-character-shading'),
            borderColor: el.getAttribute('data-character-border'),
            ligatures: el.getAttribute('data-ligatures'),
            numberForm: el.getAttribute('data-number-form'),
            numberSpacing: el.getAttribute('data-number-spacing'),
            stylisticSet: num('data-stylistic-set'),
            contextualAlternates: el.getAttribute('data-contextual-alternates'),
            language: el.getAttribute('lang'),
            enclose: el.getAttribute('data-enclose'),
            encloseStyle: el.getAttribute('data-enclose-style'),
            rubyText: el.getAttribute('data-ruby-text'),
            rubyAlign: el.getAttribute('data-ruby-align'),
            fitTextWidthCm: num('data-fit-text-width-cm'),
            eastAsianLayout: el.getAttribute('data-east-asian-layout'),
          });
        },
      },
    ];
  },
  renderHTML({ mark, HTMLAttributes }) {
    const format = normalizeCharacterFormat(mark.attrs);
    const attrs: Record<string, string> = { ...HTMLAttributes, 'data-character-format': '' };
    if (format.fontFamily) attrs['data-font-family'] = format.fontFamily;
    if (format.fontSizePt) attrs['data-font-size-pt'] = String(format.fontSizePt);
    if (format.underlineStyle) attrs['data-underline-style'] = format.underlineStyle;
    if (format.underlineColor) attrs['data-underline-color'] = format.underlineColor;
    if (format.scalePercent) attrs['data-scale-percent'] = String(format.scalePercent);
    if (format.spacingPt) attrs['data-spacing-pt'] = String(format.spacingPt);
    if (format.positionPt) attrs['data-position-pt'] = String(format.positionPt);
    if (format.kerningPt) attrs['data-kerning-pt'] = String(format.kerningPt);
    if (format.textEffect) attrs['data-text-effect'] = format.textEffect;
    if (format.effectColor) attrs['data-effect-color'] = format.effectColor;
    if (format.shadingColor) attrs['data-character-shading'] = format.shadingColor;
    if (format.borderColor) attrs['data-character-border'] = format.borderColor;
    if (format.ligatures) attrs['data-ligatures'] = format.ligatures;
    if (format.numberForm) attrs['data-number-form'] = format.numberForm;
    if (format.numberSpacing) attrs['data-number-spacing'] = format.numberSpacing;
    if (format.stylisticSet) attrs['data-stylistic-set'] = String(format.stylisticSet);
    if (format.contextualAlternates !== null) {
      attrs['data-contextual-alternates'] = String(format.contextualAlternates);
    }
    if (format.language) attrs.lang = format.language;
    if (format.enclose) attrs['data-enclose'] = format.enclose;
    if (format.encloseStyle) attrs['data-enclose-style'] = format.encloseStyle;
    if (format.rubyText) attrs['data-ruby-text'] = format.rubyText;
    if (format.rubyAlign) attrs['data-ruby-align'] = format.rubyAlign;
    if (format.fitTextWidthCm) attrs['data-fit-text-width-cm'] = String(format.fitTextWidthCm);
    if (format.eastAsianLayout) attrs['data-east-asian-layout'] = format.eastAsianLayout;
    const style = characterFormatStyle(format);
    if (style) attrs.style = style;
    return ['span', attrs, 0];
  },
  addKeyboardShortcuts() {
    const step = (direction: 1 | -1) => () => {
      const current = normalizeCharacterFormat(this.editor.getAttributes('characterFormat'));
      const size = growFontSize(current.fontSizePt ?? 11, direction);
      return this.editor.commands.setMark('characterFormat', { ...current, fontSizePt: size });
    };
    return { 'Mod-]': step(1), 'Mod-[': step(-1) };
  },
});

const AllCaps = capsMark('allCaps', 'data-all-caps', 'Mod-Shift-a');
const SmallCaps = capsMark('smallCaps', 'data-small-caps', 'Mod-Shift-k');
const HiddenText = capsMark('hiddenText', 'data-hidden-text', 'Mod-Shift-h');

/**
 * Paragraph formatting attrs (line spacing, space before/after, indent)
 * on paragraph + heading. Rendering is one inline style derived by
 * paragraphFormatStyle; data attrs carry the values through HTML.
 * Ctrl+M / Ctrl+Shift+M indent like Word.
 */
const PARAGRAPH_FORMAT_ATTRS = [
  'styleId',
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
  'styleSeparator',
] as const;
const STRING_FORMAT_ATTRS = new Set([
  'styleId',
  'lineSpacingMode',
  'shadingColor',
  'borderPreset',
  'borderColor',
  'borderStyle',
  'textDirection',
  'lineBreakRules',
  'coverField',
  'coverTemplate',
  'dropCapMode',
  'dropCapFont',
]);
const BOOLEAN_FORMAT_ATTRS = new Set([
  'keepWithNext',
  'keepLines',
  'widowControl',
  'pageBreakBefore',
  'columnBreakBefore',
  'dontHyphenate',
  'suppressLineNumbers',
  'distributedAlign',
  'styleSeparator',
  'hangingPunctuation',
  'allowLatinWrap',
]);
const ParagraphFormatExtension = Extension.create({
  name: 'paragraphFormat',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading'],
        attributes: Object.fromEntries(
          PARAGRAPH_FORMAT_ATTRS.map((attr) => [
            attr,
            {
              default: null,
              parseHTML: (element: HTMLElement) => {
                const raw = element.getAttribute(
                  attr === 'styleId' ? 'data-style-id' : `data-${attr}`,
                );
                if (raw === null) return null;
                if (attr === 'tabStops') {
                  try {
                    return JSON.parse(raw);
                  } catch {
                    return null;
                  }
                }
                if (BOOLEAN_FORMAT_ATTRS.has(attr)) return raw === 'true';
                return STRING_FORMAT_ATTRS.has(attr) ? raw : Number(raw);
              },
              renderHTML: (attributes: Record<string, unknown>) => {
                if (attributes[attr] === null || attributes[attr] === undefined) return {};
                // Style CSS first, direct paragraph formatting after
                // it so direct formatting wins per property.
                const style = [
                  paragraphStyleCss(attributes.styleId),
                  paragraphFormatStyle(normalizeParagraphFormat(attributes)),
                ]
                  .filter(Boolean)
                  .join('; ');
                const dir =
                  attributes.textDirection === 'rtl' || attributes.textDirection === 'ltr'
                    ? { dir: attributes.textDirection }
                    : {};
                const raw =
                  attr === 'tabStops' ? JSON.stringify(attributes[attr]) : String(attributes[attr]);
                const dataAttr = attr === 'styleId' ? 'data-style-id' : `data-${attr}`;
                return { [dataAttr]: raw, style, ...dir };
              },
            },
          ]),
        ),
      },
    ];
  },
  addKeyboardShortcuts() {
    const shiftIndent = (delta: number) => () => {
      const { selection } = this.editor.state;
      const type = this.editor.isActive('heading') ? 'heading' : 'paragraph';
      const current = normalizeParagraphFormat(this.editor.getAttributes(type)).indentLevel ?? 0;
      const next = Math.min(MAX_INDENT_LEVEL, Math.max(0, current + delta));
      void selection;
      return this.editor.commands.updateAttributes(type, {
        indentLevel: next === 0 ? null : next,
      });
    };
    return {
      // Word page break (Insert > Pages): split at the cursor, the
      // new block starts a fresh page.
      'Mod-Enter': () => insertPageBreak(this.editor),
      'Mod-m': shiftIndent(1),
      'Mod-Shift-m': shiftIndent(-1),
      // Word Tab inserts a tab character in body text; lists/tables/
      // code keep their own Tab behaviour.
      Tab: () => {
        if (
          this.editor.isActive('bulletList') ||
          this.editor.isActive('orderedList') ||
          this.editor.isActive('taskList') ||
          this.editor.isActive('table') ||
          this.editor.isActive('codeBlock')
        ) {
          return false;
        }
        return this.editor.commands.insertContent('\t');
      },
    };
  },
});

/**
 * Show/hide formatting marks (Word ¶, Ctrl+Shift+8): spaces render as
 * dots, tabs highlighted, hard breaks as ↵ via decorations; paragraph
 * ends get ¶ from document.css under .dockflow-doc-show-marks.
 * Toggled by transaction meta, never stored in the document.
 */
const formattingMarksKey = new PluginKey<boolean>('documentFormattingMarks');
const FormattingMarksExtension = Extension.create({
  name: 'formattingMarks',
  addProseMirrorPlugins() {
    return [
      new Plugin<boolean>({
        key: formattingMarksKey,
        state: {
          init: () => false,
          apply: (tr, value) => {
            const meta = tr.getMeta(formattingMarksKey) as boolean | undefined;
            return meta === undefined ? value : meta;
          },
        },
        props: {
          decorations: (state) => {
            if (!formattingMarksKey.getState(state)) return null;
            const decorations: Decoration[] = [];
            state.doc.descendants((node, pos) => {
              if (node.type.name === 'hardBreak') {
                decorations.push(
                  Decoration.widget(pos + 1, () => {
                    const span = document.createElement('span');
                    span.className = 'dockflow-doc-mark-break';
                    span.textContent = '↵';
                    return span;
                  }),
                );
                return false;
              }
              if (!node.isText || !node.text) return true;
              for (let i = 0; i < node.text.length; i++) {
                const ch = node.text[i];
                if (ch === ' ' || ch === '\t') {
                  decorations.push(
                    Decoration.inline(pos + i, pos + i + 1, {
                      class: ch === ' ' ? 'dockflow-doc-mark-space' : 'dockflow-doc-mark-tab',
                    }),
                  );
                }
              }
              return false;
            });
            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
  },
});

/** Select-all-instances highlight (Word Styles pane): ranges of the
 * current style, view-only decorations cleared on the next edit. */
const styleInstancesKey = new PluginKey<Array<{ from: number; to: number }>>(
  'documentStyleInstances',
);
const StyleInstancesExtension = Extension.create({
  name: 'styleInstances',
  addProseMirrorPlugins() {
    return [
      new Plugin<Array<{ from: number; to: number }>>({
        key: styleInstancesKey,
        state: {
          init: () => [],
          apply: (tr, value) => {
            const meta = tr.getMeta(styleInstancesKey) as
              | Array<{ from: number; to: number }>
              | undefined;
            if (meta !== undefined) return meta;
            return tr.docChanged ? [] : value;
          },
        },
        props: {
          decorations: (state) => {
            const ranges = styleInstancesKey.getState(state) ?? [];
            if (!ranges.length) return null;
            return DecorationSet.create(
              state.doc,
              ranges.map((range) =>
                Decoration.inline(range.from, range.to, {
                  class: 'dockflow-doc-style-instance',
                }),
              ),
            );
          },
        },
      }),
    ];
  },
});

/**
 * List formatting attrs (bullet glyph library / custom symbol,
 * numbering format, legal multilevel) on bulletList + orderedList.
 * Rendering is one inline list-style derived by listFormatStyle;
 * data attrs carry the values through HTML. Ordered `start` is
 * Tiptap's own attr (restart numbering).
 */
const ListFormatExtension = Extension.create({
  name: 'listFormat',
  addGlobalAttributes() {
    return (['bulletList', 'orderedList'] as const).map((type) => ({
      types: [type],
      attributes: Object.fromEntries(
        (['listStyle', 'bulletSymbol', 'multilevel'] as const).map((attr) => [
          attr,
          {
            default: attr === 'multilevel' ? false : null,
            parseHTML: (element: HTMLElement) => {
              const raw = element.getAttribute(`data-${attr}`);
              if (raw === null) return attr === 'multilevel' ? false : null;
              return attr === 'multilevel' ? raw === 'true' : raw;
            },
            renderHTML: (attributes: Record<string, unknown>) => {
              const value = attributes[attr];
              if (value === null || value === undefined || value === false) return {};
              const style = listFormatStyle(
                normalizeListFormat(attributes),
                type === 'orderedList',
              );
              return { [`data-${attr}`]: String(value), ...(style ? { style } : {}) };
            },
          },
        ]),
      ),
    }));
  },
});

/** Word's standard font-colour palette (name, hex). */
const FONT_COLOURS: Array<[string, string]> = [
  ['Black', '#000000'],
  ['Dark red', '#c00000'],
  ['Red', '#ff0000'],
  ['Orange', '#ed7d31'],
  ['Yellow', '#ffc000'],
  ['Green', '#70ad47'],
  ['Blue', '#4472c4'],
  ['Purple', '#7030a0'],
  ['Gray', '#595959'],
  ['White', '#ffffff'],
];

const ZOOM_MIN = 10;
const ZOOM_MAX = 500;
const ZOOM_STORAGE_KEY = 'dockflow-document-zoom';
const clampZoom = (value: number) =>
  Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(value) || 100));

function findInEditor(editor: Editor, query: string, fromSelectionEnd = true): boolean {
  if (!query) return false;
  const matches = findEditorMatches(editor, query, DEFAULT_FIND_OPTIONS);
  if (!matches.length) return false;
  const start = fromSelectionEnd ? editor.state.selection.to : 0;
  const target = matches.find((match) => match.from >= start) ?? matches[0];
  if (!target) return false;
  editor
    .chain()
    .focus()
    .setTextSelection({ from: target.from, to: Math.max(target.from, target.to) })
    .scrollIntoView()
    .run();
  return true;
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
  const [keytipsOpen, setKeytipsOpen] = useState(false);
  const [macrosOpen, setMacrosOpen] = useState(false);
  const [collaborationOpen, setCollaborationOpen] = useState(false);
  const [formatsOpen, setFormatsOpen] = useState(false);
  const [coreEditingOpen, setCoreEditingOpen] = useState(false);
  const [verificationOpen, setVerificationOpen] = useState(false);
  const [backstageOpen, setBackstageOpen] = useState(false);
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
  // Shift+F5 cycles the last three edit locations (Word §19).
  const lastEditPositionsRef = useRef<number[]>([]);
  const lastEditCycleRef = useRef(0);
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
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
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

  useEffect(() => {
    if (editor) {
      applyFieldDisplay(editor, fieldsSettingsRef.current);
      applyContentControlDesign(editor, loadContentControlsSettings().designMode);
    }
  }, [editor]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: register once per editor instance; onReady identity is not a dependency
  useEffect(() => {
    if (!editor) return;
    const storage = editor.storage.characterCount as
      | { words: () => number; characters: () => number }
      | undefined;
    if (storage) callbacks.current.onCounts(storage.words(), storage.characters());
    onReady({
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
    return () => onReady(null);
  }, [editor]);

  useEffect(() => {
    if (findSignal > 0) setFindMode('find');
  }, [findSignal]);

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
  }, [editor]);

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
          void navigator.clipboard?.writeText(lines.join('\n'));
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
        const on = localStorage.getItem(TRACK_CHANGES_KEY) !== '1';
        localStorage.setItem(TRACK_CHANGES_KEY, on ? '1' : '0');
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
      // F4 repeats the last edit (typed text or formatting mark);
      // Shift+F4 is find-next (§19, handled below).
      if (event.code === 'F4' && !event.shiftKey) {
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
      // styles, insert fields, navigation, view, symbols. Dispatch is
      // by catalogue command id, so custom template assignments from
      // the shortcuts bar override the defaults (removed bindings
      // simply do not resolve).
      {
        const binding = bindingFromKeyboardEvent(event);
        const resolved = resolveAssignments(loadShortcutAssignments(), 'Normal');
        const command =
          event.code === 'NumpadSubtract' &&
          (event.ctrlKey || event.metaKey) &&
          !event.altKey &&
          !event.shiftKey &&
          resolved.find((entry) => entry.command === 'insert.en-dash')?.effectiveBinding
            ? 'insert.en-dash'
            : binding
              ? (resolved.find(
                  (entry) =>
                    entry.effectiveBinding && normalizeBinding(entry.effectiveBinding) === binding,
                )?.command ?? null)
              : null;
        if (command) {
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
          const underline = (underlineStyle: 'single' | 'double') => {
            const current = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
            editor
              .chain()
              .focus()
              .setUnderline()
              .setMark('characterFormat', { ...current, underlineStyle })
              .run();
          };
          const grow = (direction: 1 | -1) => {
            const current = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
            const size = growFontSize(current.fontSizePt ?? 11, direction);
            editor
              .chain()
              .focus()
              .setMark('characterFormat', { ...current, fontSizePt: size })
              .run();
          };
          let handled = true;
          switch (command) {
            case 'format.word-underline':
              underline('single');
              break;
            case 'format.double-underline':
              underline('double');
              break;
            case 'format.clear-character':
              editor.chain().focus().unsetAllMarks().run();
              break;
            case 'format.clear-paragraph':
              setPara(
                Object.fromEntries(
                  PARAGRAPH_FORMAT_ATTRS.filter(
                    (attr) => attr !== 'styleId' && attr !== 'styleSeparator',
                  ).map((attr) => [attr, null]),
                ),
              );
              break;
            case 'format.grow-font':
              grow(1);
              break;
            case 'format.shrink-font':
              grow(-1);
              break;
            case 'paragraph.align-left':
              editor.chain().focus().setTextAlign('left').run();
              break;
            case 'paragraph.align-centre':
              editor.chain().focus().setTextAlign('center').run();
              break;
            case 'paragraph.align-right':
              editor.chain().focus().setTextAlign('right').run();
              break;
            case 'paragraph.justify':
              editor.chain().focus().setTextAlign('justify').run();
              break;
            case 'paragraph.hanging-indent':
              setPara({ firstLineIndentCm: -1.27 });
              break;
            case 'paragraph.remove-hanging-indent':
              setPara({ firstLineIndentCm: null });
              break;
            case 'paragraph.spacing-single':
              setPara({ lineSpacingMode: 'multiple', lineSpacingMultiple: 1 });
              break;
            case 'paragraph.spacing-double':
              setPara({ lineSpacingMode: 'multiple', lineSpacingMultiple: 2 });
              break;
            case 'paragraph.spacing-1.5':
              setPara({ lineSpacingMode: 'multiple', lineSpacingMultiple: 1.5 });
              break;
            case 'paragraph.space-before':
              setPara({ spaceBeforePt: paraAttrs().spaceBeforePt ? null : 12 });
              break;
            case 'style.list-bullet':
              editor.chain().focus().toggleBulletList().run();
              break;
            case 'edit.find-next':
              setFindMode('find');
              break;
            case 'nav.go-to':
              setFindMode('goto');
              break;
            case 'nav.last-edit': {
              const positions = lastEditPositionsRef.current;
              if (positions.length > 0) {
                const index = lastEditCycleRef.current % positions.length;
                lastEditCycleRef.current += 1;
                const pos = Math.min(positions[index] ?? 1, editor.state.doc.content.size);
                editor.chain().focus().setTextSelection(pos).run();
              }
              break;
            }
            case 'insert.column-break':
              setPara({ columnBreakBefore: true });
              break;
            case 'insert.date-field':
              insertField('DATE', new Date().toLocaleDateString());
              break;
            case 'insert.time-field':
              insertField('TIME', new Date().toLocaleTimeString());
              break;
            case 'insert.page-field':
              insertField('PAGE', '1');
              break;
            case 'insert.footnote':
              insertField('FOOTNOTE', '');
              break;
            case 'insert.endnote':
              insertField('ENDNOTE', '');
              break;
            case 'insert.index-entry': {
              const { from, to } = editor.state.selection;
              const selected = editor.state.doc.textBetween(from, to, ' ');
              insertField(`XE "${selected || 'entry'}"`, '');
              break;
            }
            case 'insert.toa-entry':
              insertField('TA', '');
              break;
            case 'insert.toc-entry':
              insertField('TC', '');
              break;
            case 'table.row-start':
              if (editor.isActive('table')) editor.chain().focus().goToPreviousCell().run();
              else handled = false;
              break;
            case 'table.row-end':
              if (editor.isActive('table')) editor.chain().focus().goToNextCell().run();
              else handled = false;
              break;
            case 'outline.promote':
            case 'outline.demote': {
              const current = [1, 2, 3, 4, 5, 6].find((level) =>
                editor.isActive('heading', { level }),
              );
              if (current) {
                const next = Math.min(
                  6,
                  Math.max(1, current + (command === 'outline.demote' ? 1 : -1)),
                ) as 1 | 2 | 3 | 4 | 5 | 6;
                editor
                  .chain()
                  .focus()
                  .setHeading({ level: next })
                  .updateAttributes('heading', { styleId: `heading-${next}` })
                  .run();
              } else handled = false;
              break;
            }
            case 'view.print-layout':
              setViewSettings((v) => ({ ...v, mode: 'print' }));
              break;
            case 'view.outline':
              setViewSettings((v) => ({ ...v, mode: 'outline' }));
              break;
            case 'view.draft':
              setViewSettings((v) => ({ ...v, mode: 'draft' }));
              break;
            case 'view.ruler':
              setViewSettings((v) => ({ ...v, rulers: !v.rulers }));
              break;
            case 'insert.nbsp':
              insertText('\u00A0');
              break;
            case 'insert.nb-hyphen':
              insertText('\u2011');
              break;
            case 'insert.optional-hyphen':
              insertText('\u00AD');
              break;
            case 'insert.em-dash':
              insertText('\u2014');
              break;
            case 'insert.en-dash':
              insertText('\u2013');
              break;
            default:
              handled = false;
          }
          if (handled) {
            event.preventDefault();
            return;
          }
      // styles, insert fields, navigation, view, symbols.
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
            .setUnderline()
            .setMark('characterFormat', { ...current, underlineStyle: 'single' })
        } else if (mod && event.shiftKey && event.code === 'KeyD') {
            .setMark('characterFormat', { ...current, underlineStyle: 'double' })
          editor
            .chain()
            .focus()
            .run();
          const current = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
        } else if (mod && !event.shiftKey && !event.altKey && event.code === 'Space') {
          editor.chain().focus().unsetAllMarks().run();
        } else if (mod && !event.shiftKey && !event.altKey && event.code === 'KeyQ') {
          setPara(Object.fromEntries(PARAGRAPH_FORMAT_ATTRS.map((attr) => [attr, null])));
        } else if (mod && event.shiftKey && (event.code === 'Period' || event.code === 'Comma')) {
          const size = growFontSize(current.fontSizePt ?? 11, event.code === 'Period' ? 1 : -1);
            .setMark('characterFormat', { ...current, fontSizePt: size })
        } else if (
          mod &&
          const current = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
          editor
            .chain()
            .focus()
            .run();
          !event.shiftKey &&
          !event.altKey &&
          ['KeyL', 'KeyE', 'KeyR', 'KeyJ'].includes(event.code)
        ) {
          const align = { KeyL: 'left', KeyE: 'center', KeyR: 'right', KeyJ: 'justify' }[
            event.code
          ] as 'left' | 'center' | 'right' | 'justify';
          editor.chain().focus().setTextAlign(align).run();
        } else if (mod && event.code === 'KeyT') {
          setPara({ firstLineIndentCm: event.shiftKey ? null : -1.27 });
        } else if (mod && !event.shiftKey && ['Digit1', 'Digit2', 'Digit5'].includes(event.code)) {
          const multiple = event.code === 'Digit1' ? 1 : event.code === 'Digit2' ? 2 : 1.5;
          setPara({ lineSpacingMode: 'multiple', lineSpacingMultiple: multiple });
        } else if (mod && !event.shiftKey && event.code === 'Digit0') {
          setPara({ spaceBeforePt: paraAttrs().spaceBeforePt ? null : 12 });
        } else if (mod && event.shiftKey && event.code === 'KeyN') {
            .setParagraph()
            .updateAttributes('paragraph', { styleId: 'normal' })
        } else if (mod && event.altKey && ['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
          const level = Number(event.code.slice(5)) as 1 | 2 | 3;
            .setHeading({ level })
            .updateAttributes('heading', { styleId: `heading-${level}` })
          editor
            .chain()
            .focus()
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
          insertField('DATE', new Date().toLocaleDateString());
        } else if (event.altKey && event.shiftKey && event.code === 'KeyT') {
          insertField('TIME', new Date().toLocaleTimeString());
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
          event.altKey &&
          event.shiftKey &&
          (event.code === 'ArrowLeft' || event.code === 'ArrowRight')
        } else if (
        ) {
          const current = [1, 2, 3, 4, 5, 6].find((level) => editor.isActive('heading', { level }));
          if (current) {
            const next = Math.min(
              6,
              Math.max(1, current + (event.code === 'ArrowRight' ? 1 : -1)),
            ) as 1 | 2 | 3 | 4 | 5 | 6;
              .setHeading({ level: next })
              .updateAttributes('heading', { styleId: `heading-${next}` })
            editor
              .chain()
              .focus()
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
  }, [editor, toggleShowMarks]);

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
  }, [editor]);

  const applyParagraphStyle = useCallback(
    (styleId: string) => {
      if (!editor) return;
      const style = documentStyle(styleId, catalogueRef.current);
      if (!style || style.kind !== 'paragraph') return;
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
    [editor],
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
    [editor],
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
  useEffect(() => {
    const disposers = DOCUMENT_SHORTCUTS.map((shortcut) =>
      registerCommand({
        id: shortcut.id,
        label: shortcut.labels.en,
        category: 'Document',
        defaultBinding: shortcut.binding,
        allowInInput: true,
      }),
    );
    return () => {
      for (const dispose of disposers) dispose();
    };
  }, []);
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
    [editor, panelId, applyParagraphStyle, viewSettings],
  );
  const runShortcutRef = useRef(runShortcut);
  runShortcutRef.current = runShortcut;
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
  }, [editor, viewSettings.mode]);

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
  }, [editor, currentParagraphStyleId]);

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
    if (!ranges.length) return;
    const tr = editor.state.tr
      .setMeta(styleInstancesKey, ranges)
      .setSelection(TextSelection.create(editor.state.doc, ranges[0].from, ranges[0].to));
    editor.view.dispatch(tr);
    editor.commands.focus();
  }, [editor, currentParagraphStyleId]);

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
          const sorted = sortIndices(keys, options).map((index) => rows[index]);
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
        while (start > 0 && blocks[start - 1].node) start--;
        while (end < blocks.length - 1 && blocks[end + 1].node) end++;
        run = blocks.slice(start, end + 1);
      }
      const runBlocks = run.filter(
        (block): block is { node: PMNode; pos: number } => block.node !== null,
      );
      if (runBlocks.length < 2) return;
      const keys = runBlocks.map((block) => block.node.textContent);
      const sorted = sortIndices(keys, options).map((index) => runBlocks[index].node);
      const from = runBlocks[0].pos;
      const last = runBlocks[runBlocks.length - 1];
      editor.view.dispatch(
        editor.state.tr.replaceWith(from, last.pos + last.node.nodeSize, sorted),
      );
      editor.commands.focus();
    },
    [editor, sortHeaderRow],
  );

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
                  separatorBefore: font.name === FONT_FAMILIES[0].name,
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
          {
            id: 'document.underline',
            label: t('document.underline', 'Underline'),
            icon: toolbarAnimatedIcon(UnderlineIcon),
            shortcut: '⌘U',
            checked: editor.isActive('underline'),
            onSelect: () => chain().toggleUnderline().run(),
          },
          (() => {
            const format = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
            const apply = (patch: Partial<typeof format>) => {
              const next = normalizeCharacterFormat({ ...format, ...patch });
              const c = chain();
              if (next.underlineStyle) c.setUnderline();
              if (isEmptyCharacterFormat(next)) c.unsetMark('characterFormat');
              else c.setMark('characterFormat', next);
              c.run();
            };
            const styleLabels: Record<UnderlineStyle, string> = {
              single: 'Single',
              double: 'Double',
              dotted: 'Dotted',
              dashed: 'Dashed',
              wavy: 'Wavy',
            };
            return {
              id: 'document.underline-style',
              label: t('document.underlineStyle', 'Underline style'),
              checked: Boolean(format.underlineStyle),
              submenu: [
                {
                  id: 'document.underline-style.none',
                  label: t('document.underlineNone', 'No underline'),
                  checked: !editor.isActive('underline') && !format.underlineStyle,
                  onSelect: () => {
                    chain().unsetUnderline().run();
                    apply({ underlineStyle: null, underlineColor: null });
                  },
                },
                ...UNDERLINE_STYLES.map((style) => ({
                  id: `document.underline-style.${style}`,
                  label: t(`document.underlineStyleName.${style}`, styleLabels[style]),
                  separatorBefore: style === 'single',
                  checked: format.underlineStyle === style,
                  onSelect: () => apply({ underlineStyle: style }),
                })),
                ...FONT_COLOURS.map(([name, colour]) => ({
                  id: `document.underline-colour.${colour}`,
                  label: `${t('document.underlineColour', 'Underline colour')}: ${name}`,
                  icon: swatchIcon(colour),
                  separatorBefore: colour === FONT_COLOURS[0][1],
                  checked: format.underlineColor === colour,
                  onSelect: () =>
                    apply({
                      underlineStyle: format.underlineStyle ?? 'single',
                      underlineColor: colour,
                    }),
                })),
                {
                  id: 'document.underline-colour.automatic',
                  label: t('document.fontColourAutomatic', 'Automatic'),
                  separatorBefore: true,
                  checked: Boolean(format.underlineStyle) && !format.underlineColor,
                  onSelect: () => apply({ underlineColor: null }),
                },
              ],
            };
          })(),
          (() => {
            const format = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
            const apply = (patch: Partial<typeof format>) => {
              const next = normalizeCharacterFormat({ ...format, ...patch });
              if (isEmptyCharacterFormat(next)) chain().unsetMark('characterFormat').run();
              else chain().setMark('characterFormat', next).run();
            };
            const effectLabels: Record<TextEffect, string> = {
              outline: 'Outline',
              shadow: 'Shadow',
              reflection: 'Reflection',
              glow: 'Glow',
            };
            const preset = (
              id: string,
              label: string,
              patch: Partial<typeof format>,
              checked: boolean,
              separatorBefore = false,
            ) => ({
              id: `document.character-advanced.${id}`,
              label,
              checked,
              separatorBefore,
              onSelect: () => apply(patch),
            });
            return {
              id: 'document.character-advanced',
              label: t('document.characterAdvanced', 'Character advanced'),
              checked: Boolean(
                format.scalePercent ||
                  format.spacingPt ||
                  format.positionPt ||
                  format.kerningPt ||
                  format.textEffect ||
                  format.shadingColor ||
                  format.borderColor,
              ),
              submenu: [
                preset(
                  'scale-normal',
                  `${t('document.characterScale', 'Scale')}: 100%`,
                  { scalePercent: null },
                  !format.scalePercent,
                ),
                ...[50, 80, 90, 110, 150, 200].map((scale) =>
                  preset(
                    `scale-${scale}`,
                    `${t('document.characterScale', 'Scale')}: ${scale}%`,
                    { scalePercent: scale },
                    format.scalePercent === scale,
                  ),
                ),
                preset(
                  'spacing-normal',
                  `${t('document.characterSpacing', 'Spacing')}: ${t('document.fontDefault', 'Default')}`,
                  { spacingPt: null },
                  !format.spacingPt,
                  true,
                ),
                ...[-1, -0.5, 0.5, 1, 2, 3].map((spacing) =>
                  preset(
                    `spacing-${spacing}`,
                    `${t('document.characterSpacing', 'Spacing')}: ${spacing > 0 ? '+' : ''}${spacing}pt`,
                    { spacingPt: spacing },
                    format.spacingPt === spacing,
                  ),
                ),
                preset(
                  'position-normal',
                  `${t('document.characterPosition', 'Position')}: ${t('document.fontDefault', 'Default')}`,
                  { positionPt: null },
                  !format.positionPt,
                  true,
                ),
                ...[3, 6, -3, -6].map((position) =>
                  preset(
                    `position-${position}`,
                    `${t('document.characterPosition', 'Position')}: ${position > 0 ? t('document.characterRaised', 'Raised') : t('document.characterLowered', 'Lowered')} ${Math.abs(position)}pt`,
                    { positionPt: position },
                    format.positionPt === position,
                  ),
                ),
                preset(
                  'kerning',
                  t('document.characterKerning', 'Kerning for fonts 12pt and above'),
                  { kerningPt: format.kerningPt ? null : 12 },
                  Boolean(format.kerningPt),
                  true,
                ),
                preset(
                  'effect-none',
                  `${t('document.textEffect', 'Text effect')}: ${t('document.fontDefault', 'Default')}`,
                  { textEffect: null, effectColor: null },
                  !format.textEffect,
                  true,
                ),
                ...TEXT_EFFECTS.map((effect) =>
                  preset(
                    `effect-${effect}`,
                    `${t('document.textEffect', 'Text effect')}: ${t(`document.textEffectName.${effect}`, effectLabels[effect])}`,
                    { textEffect: effect },
                    format.textEffect === effect,
                  ),
                ),
                ...FONT_COLOURS.map(([name, colour]) => ({
                  id: `document.character-advanced.effect-colour.${colour}`,
                  label: `${t('document.textEffectColour', 'Effect colour')}: ${name}`,
                  icon: swatchIcon(colour),
                  separatorBefore: colour === FONT_COLOURS[0][1],
                  checked: format.effectColor === colour,
                  onSelect: () =>
                    apply({ textEffect: format.textEffect ?? 'shadow', effectColor: colour }),
                })),
                ...FONT_COLOURS.map(([name, colour]) => ({
                  id: `document.character-advanced.shading.${colour}`,
                  label: `${t('document.characterShading', 'Character shading')}: ${name}`,
                  icon: swatchIcon(colour),
                  separatorBefore: colour === FONT_COLOURS[0][1],
                  checked: format.shadingColor === colour,
                  onSelect: () => apply({ shadingColor: colour }),
                })),
                preset(
                  'shading-none',
                  t('document.characterShadingNone', 'No character shading'),
                  { shadingColor: null },
                  !format.shadingColor,
                ),
                ...FONT_COLOURS.map(([name, colour]) => ({
                  id: `document.character-advanced.border.${colour}`,
                  label: `${t('document.characterBorder', 'Character border')}: ${name}`,
                  icon: swatchIcon(colour),
                  separatorBefore: colour === FONT_COLOURS[0][1],
                  checked: format.borderColor === colour,
                  onSelect: () => apply({ borderColor: colour }),
                })),
                preset(
                  'border-none',
                  t('document.characterBorderNone', 'No character border'),
                  { borderColor: null },
                  !format.borderColor,
                ),
              ],
            };
          })(),
          (() => {
            const format = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
            const apply = (patch: Partial<typeof format>) => {
              const next = normalizeCharacterFormat({ ...format, ...patch });
              if (isEmptyCharacterFormat(next)) chain().unsetMark('characterFormat').run();
              else chain().setMark('characterFormat', next).run();
            };
            const ligatureLabels: Record<LigatureMode, string> = {
              none: 'None',
              standard: 'Standard only',
              contextual: 'Contextual only',
              historical: 'Historical only',
              discretionary: 'Discretionary only',
              'standard-contextual': 'Standard and contextual',
              'standard-historical': 'Standard and historical',
              'contextual-historical': 'Contextual and historical',
              'standard-contextual-historical': 'Standard, contextual and historical',
              all: 'All',
            };
            const item = (
              id: string,
              label: string,
              patch: Partial<typeof format>,
              checked: boolean,
              separatorBefore = false,
            ) => ({
              id: `document.opentype.${id}`,
              label,
              checked,
              separatorBefore,
              onSelect: () => apply(patch),
            });
            return {
              id: 'document.opentype',
              label: t('document.openType', 'OpenType'),
              checked: Boolean(
                format.ligatures ||
                  format.numberForm ||
                  format.numberSpacing ||
                  format.stylisticSet ||
                  format.contextualAlternates !== null ||
                  format.language,
              ),
              submenu: [
                item(
                  'ligatures-default',
                  `${t('document.ligatures', 'Ligatures')}: ${t('document.fontDefault', 'Default')}`,
                  { ligatures: null },
                  !format.ligatures,
                ),
                ...LIGATURE_MODES.map((mode) =>
                  item(
                    `ligatures-${mode}`,
                    `${t('document.ligatures', 'Ligatures')}: ${t(`document.ligatureMode.${mode}`, ligatureLabels[mode])}`,
                    { ligatures: mode },
                    format.ligatures === mode,
                  ),
                ),
                item(
                  'number-form-default',
                  `${t('document.numberForm', 'Number form')}: ${t('document.fontDefault', 'Default')}`,
                  { numberForm: null },
                  !format.numberForm,
                  true,
                ),
                item(
                  'number-form-lining',
                  `${t('document.numberForm', 'Number form')}: ${t('document.numberFormLining', 'Lining')}`,
                  { numberForm: 'lining' },
                  format.numberForm === 'lining',
                ),
                item(
                  'number-form-oldstyle',
                  `${t('document.numberForm', 'Number form')}: ${t('document.numberFormOldstyle', 'Old-style')}`,
                  { numberForm: 'oldstyle' },
                  format.numberForm === 'oldstyle',
                ),
                item(
                  'number-spacing-default',
                  `${t('document.numberSpacing', 'Number spacing')}: ${t('document.fontDefault', 'Default')}`,
                  { numberSpacing: null },
                  !format.numberSpacing,
                  true,
                ),
                item(
                  'number-spacing-proportional',
                  `${t('document.numberSpacing', 'Number spacing')}: ${t('document.numberSpacingProportional', 'Proportional')}`,
                  { numberSpacing: 'proportional' },
                  format.numberSpacing === 'proportional',
                ),
                item(
                  'number-spacing-tabular',
                  `${t('document.numberSpacing', 'Number spacing')}: ${t('document.numberSpacingTabular', 'Tabular')}`,
                  { numberSpacing: 'tabular' },
                  format.numberSpacing === 'tabular',
                ),
                item(
                  'stylistic-set-none',
                  `${t('document.stylisticSet', 'Stylistic set')}: ${t('document.fontDefault', 'Default')}`,
                  { stylisticSet: null },
                  !format.stylisticSet,
                  true,
                ),
                ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((set) =>
                  item(
                    `stylistic-set-${set}`,
                    `${t('document.stylisticSet', 'Stylistic set')} ${set}`,
                    { stylisticSet: set },
                    format.stylisticSet === set,
                  ),
                ),
                item(
                  'contextual-alternates',
                  t('document.contextualAlternates', 'Contextual alternates'),
                  {
                    contextualAlternates: format.contextualAlternates === false ? null : false,
                  },
                  format.contextualAlternates !== false,
                  true,
                ),
                item(
                  'language-default',
                  `${t('document.runLanguage', 'Language')}: ${t('document.fontDefault', 'Default')}`,
                  { language: null },
                  !format.language,
                  true,
                ),
                ...RUN_LANGUAGES.map(([tag, name]) =>
                  item(
                    `language-${tag}`,
                    `${t('document.runLanguage', 'Language')}: ${name}`,
                    { language: tag },
                    format.language === tag,
                  ),
                ),
              ],
            };
          })(),
          (() => {
            const format = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
            const apply = (patch: Partial<typeof format>) => {
              const next = normalizeCharacterFormat({ ...format, ...patch });
              if (isEmptyCharacterFormat(next)) chain().unsetMark('characterFormat').run();
              else chain().setMark('characterFormat', next).run();
            };
            const encloseLabels: Record<EncloseShape, string> = {
              circle: 'Circle',
              box: 'Box',
              triangle: 'Triangle',
              diamond: 'Diamond',
            };
            const rubyLabels: Record<RubyAlign, string> = {
              left: 'Left',
              center: 'Center',
              right: 'Right',
              distributed: 'Distributed',
            };
            const item = (
              id: string,
              label: string,
              patch: Partial<typeof format>,
              checked: boolean,
              separatorBefore = false,
            ) => ({
              id: `document.character-layout.${id}`,
              label,
              checked,
              separatorBefore,
              onSelect: () => apply(patch),
            });
            return {
              id: 'document.character-layout',
              label: t('document.characterLayout', 'Enclose / phonetic / fit'),
              checked: Boolean(
                format.enclose ||
                  format.rubyText ||
                  format.fitTextWidthCm ||
                  format.eastAsianLayout,
              ),
              submenu: [
                item(
                  'enclose-none',
                  `${t('document.encloseCharacters', 'Enclose characters')}: ${t('document.fontDefault', 'Default')}`,
                  { enclose: null, encloseStyle: null },
                  !format.enclose,
                ),
                ...ENCLOSE_SHAPES.map((shape) =>
                  item(
                    `enclose-${shape}`,
                    `${t('document.encloseCharacters', 'Enclose characters')}: ${t(`document.encloseShape.${shape}`, encloseLabels[shape])}`,
                    { enclose: shape, encloseStyle: format.encloseStyle ?? 'shrink' },
                    format.enclose === shape,
                  ),
                ),
                item(
                  'enclose-style-shrink',
                  t('document.encloseShrink', 'Enclose style: shrink text'),
                  { enclose: format.enclose ?? 'circle', encloseStyle: 'shrink' },
                  format.encloseStyle === 'shrink',
                  true,
                ),
                item(
                  'enclose-style-enlarge',
                  t('document.encloseEnlarge', 'Enclose style: enlarge symbol'),
                  { enclose: format.enclose ?? 'circle', encloseStyle: 'enlarge' },
                  format.encloseStyle === 'enlarge',
                ),
                {
                  id: 'document.character-layout.ruby-edit',
                  label: t('document.phoneticGuideEdit', 'Phonetic guide / fit text…'),
                  separatorBefore: true,
                  checked: Boolean(format.rubyText || format.fitTextWidthCm),
                  onSelect: () => {
                    setRubyDraft(format.rubyText ?? '');
                    setFitDraft(format.fitTextWidthCm ? String(format.fitTextWidthCm) : '');
                    setToolBar((open) => (open === 'character-layout' ? null : 'character-layout'));
                  },
                },
                ...RUBY_ALIGNS.map((align) =>
                  item(
                    `ruby-align-${align}`,
                    `${t('document.phoneticAlign', 'Phonetic alignment')}: ${t(`document.rubyAlign.${align}`, rubyLabels[align])}`,
                    { rubyAlign: align },
                    (format.rubyAlign ?? 'center') === align,
                  ),
                ),
                item(
                  'ruby-none',
                  t('document.phoneticGuideNone', 'No phonetic guide'),
                  { rubyText: null, rubyAlign: null },
                  !format.rubyText,
                ),
                item(
                  'fit-none',
                  `${t('document.fitText', 'Fit text')}: ${t('document.fontDefault', 'Default')}`,
                  { fitTextWidthCm: null },
                  !format.fitTextWidthCm,
                  true,
                ),
                ...FIT_TEXT_WIDTHS_CM.map((width) =>
                  item(
                    `fit-${width}`,
                    `${t('document.fitText', 'Fit text')}: ${width} cm`,
                    { fitTextWidthCm: width },
                    format.fitTextWidthCm === width,
                  ),
                ),
                item(
                  'east-asian-none',
                  `${t('document.eastAsianLayout', 'East Asian layout')}: ${t('document.fontDefault', 'Default')}`,
                  { eastAsianLayout: null },
                  !format.eastAsianLayout,
                  true,
                ),
                item(
                  'east-asian-horizontal-in-vertical',
                  t('document.horizontalInVertical', 'Horizontal in vertical'),
                  { eastAsianLayout: 'horizontal-in-vertical' },
                  format.eastAsianLayout === 'horizontal-in-vertical',
                ),
                item(
                  'east-asian-combine-characters',
                  t('document.combineCharacters', 'Combine characters'),
                  { eastAsianLayout: 'combine-characters' },
                  format.eastAsianLayout === 'combine-characters',
                ),
              ],
            };
          })(),
          {
            id: 'document.strike',
            label: t('document.strike', 'Strikethrough'),
            icon: Strikethrough,
            checked: editor.isActive('strike'),
            onSelect: () => chain().unsetMark('doubleStrike').toggleStrike().run(),
          },
          {
            id: 'document.double-strike',
            label: t('document.doubleStrike', 'Double strikethrough'),
            icon: DoubleStrikeIcon,
            checked: editor.isActive('doubleStrike'),
            onSelect: () => chain().unsetMark('strike').toggleMark('doubleStrike').run(),
          },
          {
            id: 'document.highlight',
            label: t('document.highlight', 'Highlight'),
            icon: Highlighter,
            checked: editor.isActive('highlight'),
            submenu: [
              ...HIGHLIGHT_COLOURS.map(([name, colour]) => ({
                id: `document.highlight.${colour}`,
                label: t(`document.highlightColour.${name}`, name),
                icon: swatchIcon(colour),
                checked: editor.isActive('highlight', { color: colour }),
                onSelect: () => chain().setHighlight({ color: colour }).run(),
              })),
              {
                id: 'document.highlight.none',
                label: t('document.noHighlight', 'No highlight'),
                separatorBefore: true,
                onSelect: () => chain().unsetHighlight().run(),
              },
              {
                id: 'document.highlight.custom',
                label: t('document.customHighlight', 'Custom colour…'),
                onSelect: () => {
                  const current = editor.getAttributes('highlight').color;
                  if (typeof current === 'string' && /^#[0-9a-f]{6}$/i.test(current)) {
                    setCustomHighlight(current);
                  }
                  setToolBar((open) => (open === 'highlight' ? null : 'highlight'));
                },
              },
            ],
          },
          {
            id: 'document.subscript',
            label: t('document.subscript', 'Subscript'),
            icon: Subscript,
            shortcut: '⌃=',
            checked: editor.isActive('subscript'),
            onSelect: () => chain().toggleMark('subscript').run(),
          },
          {
            id: 'document.superscript',
            label: t('document.superscript', 'Superscript'),
            icon: Superscript,
            shortcut: '⌃⇧=',
            checked: editor.isActive('superscript'),
            onSelect: () => chain().toggleMark('superscript').run(),
          },
          {
            id: 'document.font-colour',
            label: t('document.fontColour', 'Font colour'),
            icon: Baseline,
            checked: editor.isActive('textColour'),
            submenu: [
              ...FONT_COLOURS.map(([name, colour]) => ({
                id: `document.font-colour.${colour}`,
                label: t(`document.fontColourName.${name}`, name),
                icon: swatchIcon(colour),
                checked: editor.isActive('textColour', { color: colour }),
                onSelect: () => chain().setMark('textColour', { color: colour }).run(),
              })),
              {
                id: 'document.font-colour.automatic',
                label: t('document.fontColourAutomatic', 'Automatic'),
                separatorBefore: true,
                onSelect: () => chain().unsetMark('textColour').run(),
              },
              {
                id: 'document.font-colour.custom',
                label: t('document.customColour', 'Custom colour…'),
                onSelect: () => setToolBar((open) => (open === 'colour' ? null : 'colour')),
              },
            ],
          },
          {
            id: 'document.change-case',
            label: t('document.changeCase', 'Change case'),
            icon: CaseSensitive,
            submenu: (
              [
                ['sentence', 'Sentence case.'],
                ['lower', 'lowercase'],
                ['upper', 'UPPERCASE'],
                ['capitalize', 'Capitalize Each Word'],
                ['toggle', 'tOGGLE cASE'],
              ] as Array<[ChangeCaseMode, string]>
            ).map(([mode, label]) => ({
              id: `document.change-case.${mode}`,
              label: t(`document.changeCaseMode.${mode}`, label),
              onSelect: () => applyChangeCase(mode),
            })),
          },
          {
            id: 'document.caps',
            label: t('document.caps', 'Caps / hidden'),
            submenu: [
              {
                id: 'document.all-caps',
                label: t('document.allCaps', 'ALL CAPS'),
                shortcut: '⌃⇧A',
                checked: editor.isActive('allCaps'),
                onSelect: () => chain().unsetMark('smallCaps').toggleMark('allCaps').run(),
              },
              {
                id: 'document.small-caps',
                label: t('document.smallCaps', 'Small caps'),
                shortcut: '⌃⇧K',
                checked: editor.isActive('smallCaps'),
                onSelect: () => chain().unsetMark('allCaps').toggleMark('smallCaps').run(),
              },
              {
                id: 'document.hidden-text',
                label: t('document.hiddenText', 'Hidden text'),
                shortcut: '⌃⇧H',
                checked: editor.isActive('hiddenText'),
                onSelect: () => chain().toggleMark('hiddenText').run(),
              },
            ],
          },
          {
            id: 'document.clear-formatting',
            label: t('document.clearFormatting', 'Clear all formatting'),
            icon: Eraser,
            onSelect: () => chain().unsetAllMarks().setParagraph().run(),
          },
          {
            id: 'document.code',
            label: t('document.code', 'Inline code'),
            icon: Code,
            checked: editor.isActive('code'),
            onSelect: () => chain().toggleCode().run(),
          },
          (() => {
            const bulletFormat = normalizeListFormat(editor.getAttributes('bulletList'));
            const applyBullet = (patch: Record<string, unknown>) => {
              if (!editor.isActive('bulletList')) chain().toggleBulletList().run();
              chain().updateAttributes('bulletList', patch).run();
            };
            return {
              id: 'document.bullet-list',
              label: t('document.bulletList', 'Bullet list'),
              icon: toolbarAnimatedIcon(ListIcon),
              checked: editor.isActive('bulletList'),
              separatorBefore: true,
              submenu: [
                {
                  id: 'document.bullet-list.toggle',
                  label: t('document.bulletList', 'Bullet list'),
                  checked: editor.isActive('bulletList'),
                  onSelect: () => chain().toggleBulletList().run(),
                },
                ...BULLET_STYLES.map((style) => ({
                  id: `document.bullet-style.${style.id}`,
                  label: `${style.symbol || '∅'}  ${style.label}`,
                  separatorBefore: style.id === 'disc',
                  checked:
                    editor.isActive('bulletList') &&
                    !bulletFormat.bulletSymbol &&
                    (bulletFormat.bulletStyle ?? 'disc') === style.id,
                  onSelect: () =>
                    applyBullet({
                      listStyle: style.id === 'disc' ? null : style.id,
                      bulletSymbol: null,
                    }),
                })),
                ...BULLET_SYMBOLS.map((symbol) => ({
                  id: `document.bullet-symbol.${symbol}`,
                  label: `${t('document.defineBullet', 'Define bullet')}: ${symbol}`,
                  separatorBefore: symbol === BULLET_SYMBOLS[0],
                  checked: bulletFormat.bulletSymbol === symbol,
                  onSelect: () => applyBullet({ bulletSymbol: symbol, listStyle: null }),
                })),
              ],
            };
          })(),
          (() => {
            const numberFormat = normalizeListFormat(editor.getAttributes('orderedList'));
            const applyNumber = (patch: Record<string, unknown>) => {
              if (!editor.isActive('orderedList')) chain().toggleOrderedList().run();
              chain().updateAttributes('orderedList', patch).run();
            };
            return {
              id: 'document.ordered-list',
              label: t('document.orderedList', 'Numbered list'),
              icon: ListOrdered,
              checked: editor.isActive('orderedList'),
              submenu: [
                {
                  id: 'document.ordered-list.toggle',
                  label: t('document.orderedList', 'Numbered list'),
                  checked: editor.isActive('orderedList'),
                  onSelect: () => chain().toggleOrderedList().run(),
                },
                ...NUMBER_FORMATS.map((format) => ({
                  id: `document.number-format.${format.id}`,
                  label: format.label,
                  separatorBefore: format.id === 'decimal',
                  checked:
                    editor.isActive('orderedList') &&
                    !numberFormat.multilevel &&
                    (numberFormat.numberFormat ?? 'decimal') === format.id,
                  onSelect: () =>
                    applyNumber({
                      listStyle: format.id === 'decimal' ? null : format.id,
                      multilevel: false,
                    }),
                })),
                {
                  id: 'document.multilevel',
                  label: t('document.multilevelList', 'Multilevel (1. / 1.1 / 1.1.1)'),
                  separatorBefore: true,
                  checked: editor.isActive('orderedList') && numberFormat.multilevel,
                  onSelect: () =>
                    applyNumber({ multilevel: !numberFormat.multilevel, listStyle: null }),
                },
                ...MULTILEVEL_GALLERY.map((preset) => ({
                  id: `document.multilevel-gallery.${preset.id}`,
                  label: `${t(`document.listGallery.${preset.id}`, preset.name)} ${levelMarker(preset, [1, 1])}`,
                  separatorBefore: preset.id === 'legal',
                  checked: editor.isActive('orderedList') && numberFormat.multilevel,
                  onSelect: () =>
                    applyNumber({
                      multilevel: preset.id !== 'bullets',
                      listStyle: preset.id === 'legal' ? 'padded' : null,
                    }),
                })),
                {
                  id: 'document.list-promote',
                  label: t('document.promoteListLevel', 'Promote list level'),
                  separatorBefore: true,
                  onSelect: () => chain().liftListItem('listItem').run(),
                },
                {
                  id: 'document.list-demote',
                  label: t('document.demoteListLevel', 'Demote list level'),
                  onSelect: () => chain().sinkListItem('listItem').run(),
                },
                {
                  id: 'document.list-resume',
                  label: t('document.resumeNumbering', 'Resume numbering'),
                  onSelect: () => applyNumber({ start: null }),
                },
                ...[1, 2, 5, 10].map((start) => ({
                  id: `document.number-start.${start}`,
                  label:
                    start === 1
                      ? t('document.restartNumbering', 'Restart numbering at 1')
                      : `${t('document.startNumberingAt', 'Start numbering at')} ${start}`,
                  separatorBefore: start === 1,
                  checked: editor.isActive('orderedList') && (numberFormat.start ?? 1) === start,
                  onSelect: () => applyNumber({ start }),
                })),
              ],
            };
          })(),
          {
            id: 'document.task-list',
            label: t('document.taskList', 'Task list'),
            icon: ListChecks,
            checked: editor.isActive('taskList'),
            onSelect: () => chain().toggleTaskList().run(),
          },
          {
            id: 'document.quote',
            label: t('document.quote', 'Quote'),
            icon: Quote,
            checked: editor.isActive('blockquote'),
            onSelect: () => chain().toggleBlockquote().run(),
          },
          (() => {
            const blockType = editor.isActive('heading') ? 'heading' : 'paragraph';
            const distributed = Boolean(
              normalizeParagraphFormat(editor.getAttributes(blockType)).distributedAlign,
            );
            const align = (value: 'left' | 'center' | 'right' | 'justify') => () =>
              chain()
                .setTextAlign(value)
                .updateAttributes(blockType, { distributedAlign: null })
                .run();
            return {
              id: 'document.align',
              label: t('document.align', 'Alignment'),
              icon: toolbarAnimatedIcon(AlignLeftIcon),
              separatorBefore: true,
              checked: distributed,
              submenu: [
                {
                  id: 'document.align-left',
                  label: t('document.alignLeft', 'Align left'),
                  icon: toolbarAnimatedIcon(AlignLeftIcon),
                  checked: !distributed && editor.isActive({ textAlign: 'left' }),
                  onSelect: align('left'),
                },
                {
                  id: 'document.align-center',
                  label: t('document.alignCenter', 'Align centre'),
                  icon: toolbarAnimatedIcon(AlignCenterIcon),
                  checked: !distributed && editor.isActive({ textAlign: 'center' }),
                  onSelect: align('center'),
                },
                {
                  id: 'document.align-right',
                  label: t('document.alignRight', 'Align right'),
                  icon: toolbarAnimatedIcon(AlignRightIcon),
                  checked: !distributed && editor.isActive({ textAlign: 'right' }),
                  onSelect: align('right'),
                },
                {
                  id: 'document.align-justify',
                  label: t('document.alignJustify', 'Justify'),
                  icon: AlignJustify,
                  checked: !distributed && editor.isActive({ textAlign: 'justify' }),
                  onSelect: align('justify'),
                },
                {
                  id: 'document.align-distributed',
                  label: t('document.alignDistributed', 'Distributed'),
                  icon: AlignJustify,
                  checked: distributed,
                  onSelect: () =>
                    chain()
                      .setTextAlign('justify')
                      .updateAttributes(blockType, { distributedAlign: true })
                      .run(),
                },
              ],
            };
          })(),
          (() => {
            const blockType = editor.isActive('heading') ? 'heading' : 'paragraph';
            const format: ParagraphFormat = normalizeParagraphFormat(
              editor.getAttributes(blockType),
            );
            const setFormat = (patch: Partial<ParagraphFormat>) =>
              chain().updateAttributes(blockType, patch).run();
            const indent = format.indentLevel ?? 0;
            return {
              id: 'document.paragraph-format',
              label: t('document.paragraphFormat', 'Paragraph'),
              icon: Pilcrow,
              submenu: [
                {
                  id: 'document.indent-increase',
                  label: t('document.indentIncrease', 'Increase indent'),
                  icon: ListIndentIncrease,
                  shortcut: '⌃M',
                  onSelect: () =>
                    setFormat({ indentLevel: Math.min(MAX_INDENT_LEVEL, indent + 1) }),
                },
                {
                  id: 'document.indent-decrease',
                  label: t('document.indentDecrease', 'Decrease indent'),
                  icon: ListIndentDecrease,
                  shortcut: '⌃⇧M',
                  onSelect: () => setFormat({ indentLevel: indent <= 1 ? null : indent - 1 }),
                },
                ...LINE_SPACING_MULTIPLES.map((multiple) => ({
                  id: `document.line-spacing.${multiple}`,
                  label: `${t('document.lineSpacing', 'Line spacing')} ${multiple}`,
                  separatorBefore: multiple === LINE_SPACING_MULTIPLES[0],
                  checked:
                    format.lineSpacingMode === 'multiple' &&
                    format.lineSpacingMultiple === multiple,
                  onSelect: () =>
                    setFormat({
                      lineSpacingMode: 'multiple',
                      lineSpacingMultiple: multiple,
                      lineSpacingPt: null,
                    }),
                })),
                ...([14, 18, 24] as const).map((pt) => ({
                  id: `document.line-spacing.exact-${pt}`,
                  label: `${t('document.lineSpacingExact', 'Line spacing exact')} ${pt}pt`,
                  checked: format.lineSpacingMode === 'exact' && format.lineSpacingPt === pt,
                  onSelect: () =>
                    setFormat({
                      lineSpacingMode: 'exact',
                      lineSpacingPt: pt,
                      lineSpacingMultiple: null,
                    }),
                })),
                ...([14, 18, 24] as const).map((pt) => ({
                  id: `document.line-spacing.at-least-${pt}`,
                  label: `${t('document.lineSpacingAtLeast', 'Line spacing at least')} ${pt}pt`,
                  checked: format.lineSpacingMode === 'atLeast' && format.lineSpacingPt === pt,
                  onSelect: () =>
                    setFormat({
                      lineSpacingMode: 'atLeast',
                      lineSpacingPt: pt,
                      lineSpacingMultiple: null,
                    }),
                })),
                {
                  id: 'document.space-before-toggle',
                  label: format.spaceBeforePt
                    ? t('document.removeSpaceBefore', 'Remove space before paragraph')
                    : t('document.addSpaceBefore', 'Add space before paragraph'),
                  separatorBefore: true,
                  onSelect: () =>
                    setFormat({
                      spaceBeforePt: format.spaceBeforePt ? null : ADD_SPACE_BEFORE_PT,
                    }),
                },
                {
                  id: 'document.space-after-toggle',
                  label: format.spaceAfterPt
                    ? t('document.removeSpaceAfter', 'Remove space after paragraph')
                    : t('document.addSpaceAfter', 'Add space after paragraph'),
                  onSelect: () =>
                    setFormat({
                      spaceAfterPt: format.spaceAfterPt ? null : ADD_SPACE_AFTER_PT,
                    }),
                },
                ...SPACE_PRESETS_PT.map((pt) => ({
                  id: `document.space-before.${pt}`,
                  label: `${t('document.spaceBefore', 'Space before')} ${pt}pt`,
                  checked: (format.spaceBeforePt ?? 0) === pt,
                  onSelect: () => setFormat({ spaceBeforePt: pt === 0 ? null : pt }),
                })),
                ...SPACE_PRESETS_PT.map((pt) => ({
                  id: `document.space-after.${pt}`,
                  label: `${t('document.spaceAfter', 'Space after')} ${pt}pt`,
                  checked: (format.spaceAfterPt ?? 0) === pt,
                  onSelect: () => setFormat({ spaceAfterPt: pt === 0 ? null : pt }),
                })),
                {
                  id: 'document.shading-none',
                  label: t('document.shadingNone', 'Shading: no fill'),
                  separatorBefore: true,
                  checked: !format.shadingColor,
                  onSelect: () => setFormat({ shadingColor: null }),
                },
                ...SHADING_COLOURS.map(([name, hex]) => ({
                  id: `document.shading.${hex}`,
                  label: `${t('document.shading', 'Shading')}: ${name}`,
                  checked: format.shadingColor === hex,
                  onSelect: () => setFormat({ shadingColor: hex }),
                })),
                {
                  id: 'document.border-none',
                  label: t('document.borderNone', 'Borders: none'),
                  separatorBefore: true,
                  checked: !format.borderPreset,
                  onSelect: () => setFormat({ borderPreset: null }),
                },
                ...BORDER_PRESETS.map((preset) => ({
                  id: `document.border.${preset}`,
                  label: `${t('document.borders', 'Borders')}: ${preset}`,
                  checked: format.borderPreset === preset,
                  onSelect: () =>
                    setFormat({
                      borderPreset: preset,
                      borderColor: format.borderColor ?? '#000000',
                      borderWidthPt: format.borderWidthPt ?? 0.5,
                      borderStyle: format.borderStyle ?? 'solid',
                    }),
                })),
                ...BORDER_STYLES.map((style) => ({
                  id: `document.border-style.${style}`,
                  label: `${t('document.borderStyle', 'Border style')}: ${style}`,
                  checked: (format.borderStyle ?? 'solid') === style,
                  onSelect: () => setFormat({ borderStyle: style }),
                })),
                ...BORDER_WIDTHS_PT.map((pt) => ({
                  id: `document.border-width.${pt}`,
                  label: `${t('document.borderWidth', 'Border width')} ${pt}pt`,
                  checked: (format.borderWidthPt ?? 0.5) === pt,
                  onSelect: () => setFormat({ borderWidthPt: pt }),
                })),
                ...FONT_COLOURS.map(([name, hex]) => ({
                  id: `document.border-colour.${hex}`,
                  label: `${t('document.borderColour', 'Border colour')}: ${name}`,
                  checked: (format.borderColor ?? '#000000') === hex,
                  onSelect: () => setFormat({ borderColor: hex }),
                })),
                ...INDENT_PRESETS_CM.map((cm) => ({
                  id: `document.indent-left.${cm}`,
                  label: `${t('document.indentLeft', 'Left indent')} ${cm}cm`,
                  separatorBefore: cm === INDENT_PRESETS_CM[0],
                  checked: (format.indentLeftCm ?? 0) === cm,
                  onSelect: () => setFormat({ indentLeftCm: cm === 0 ? null : cm }),
                })),
                ...INDENT_PRESETS_CM.map((cm) => ({
                  id: `document.indent-right.${cm}`,
                  label: `${t('document.indentRight', 'Right indent')} ${cm}cm`,
                  checked: (format.indentRightCm ?? 0) === cm,
                  onSelect: () => setFormat({ indentRightCm: cm === 0 ? null : cm }),
                })),
                {
                  id: 'document.first-line.none',
                  label: t('document.firstLineNone', 'First line: none'),
                  checked: !format.firstLineIndentCm,
                  onSelect: () => setFormat({ firstLineIndentCm: null }),
                },
                {
                  id: 'document.first-line.indent',
                  label: t('document.firstLineIndent', 'First line: indent'),
                  checked: format.firstLineIndentCm === FIRST_LINE_INDENT_CM,
                  onSelect: () => setFormat({ firstLineIndentCm: FIRST_LINE_INDENT_CM }),
                },
                {
                  id: 'document.first-line.hanging',
                  label: t('document.firstLineHanging', 'First line: hanging'),
                  checked: format.firstLineIndentCm === -FIRST_LINE_INDENT_CM,
                  onSelect: () => setFormat({ firstLineIndentCm: -FIRST_LINE_INDENT_CM }),
                },
                {
                  id: 'document.keep-with-next',
                  label: t('document.keepWithNext', 'Keep with next'),
                  separatorBefore: true,
                  checked: format.keepWithNext === true,
                  onSelect: () => setFormat({ keepWithNext: format.keepWithNext ? null : true }),
                },
                {
                  id: 'document.keep-lines',
                  label: t('document.keepLines', 'Keep lines together'),
                  checked: format.keepLines === true,
                  onSelect: () => setFormat({ keepLines: format.keepLines ? null : true }),
                },
                {
                  id: 'document.widow-control',
                  label: t('document.widowControl', 'Widow/orphan control'),
                  checked: format.widowControl !== false,
                  onSelect: () =>
                    setFormat({ widowControl: format.widowControl === false ? true : false }),
                },
                {
                  id: 'document.page-break-before',
                  label: t('document.pageBreakBefore', 'Page break before'),
                  checked: format.pageBreakBefore === true,
                  onSelect: () =>
                    setFormat({ pageBreakBefore: format.pageBreakBefore ? null : true }),
                },
                {
                  id: 'document.dont-hyphenate',
                  label: t('document.dontHyphenate', "Don't hyphenate"),
                  checked: format.dontHyphenate === true,
                  onSelect: () => setFormat({ dontHyphenate: format.dontHyphenate ? null : true }),
                },
                {
                  id: 'document.suppress-line-numbers',
                  label: t('document.suppressLineNumbers', 'Suppress line numbers'),
                  checked: format.suppressLineNumbers === true,
                  onSelect: () =>
                    setFormat({
                      suppressLineNumbers: format.suppressLineNumbers ? null : true,
                    }),
                },
                {
                  id: 'document.outline-level.body',
                  label: t('document.outlineBodyText', 'Outline level: body text'),
                  separatorBefore: true,
                  checked: !format.outlineLevel,
                  onSelect: () => setFormat({ outlineLevel: null }),
                },
                ...OUTLINE_LEVELS.map((level) => ({
                  id: `document.outline-level.${level}`,
                  label: `${t('document.outlineLevel', 'Outline level')} ${level}`,
                  checked: format.outlineLevel === level,
                  onSelect: () => setFormat({ outlineLevel: level }),
                })),
                {
                  id: 'document.text-direction.default',
                  label: `${t('document.textDirection', 'Text direction')}: ${t('document.fontDefault', 'Default')}`,
                  separatorBefore: true,
                  checked: !format.textDirection,
                  onSelect: () => setFormat({ textDirection: null }),
                },
                {
                  id: 'document.text-direction.ltr',
                  label: t('document.textDirectionLtr', 'Left-to-right'),
                  checked: format.textDirection === 'ltr',
                  onSelect: () => setFormat({ textDirection: 'ltr' }),
                },
                {
                  id: 'document.text-direction.rtl',
                  label: t('document.textDirectionRtl', 'Right-to-left'),
                  checked: format.textDirection === 'rtl',
                  onSelect: () => setFormat({ textDirection: 'rtl' }),
                },
                {
                  id: 'document.line-break.standard',
                  label: t('document.lineBreakStandard', 'Asian line breaks: standard'),
                  separatorBefore: true,
                  checked: (format.lineBreakRules ?? 'standard') === 'standard',
                  onSelect: () => setFormat({ lineBreakRules: 'standard' }),
                },
                {
                  id: 'document.line-break.strict',
                  label: t('document.lineBreakStrict', 'Asian line breaks: strict'),
                  checked: format.lineBreakRules === 'strict',
                  onSelect: () => setFormat({ lineBreakRules: 'strict' }),
                },
                {
                  id: 'document.hanging-punctuation',
                  label: t('document.hangingPunctuation', 'Allow hanging punctuation'),
                  checked: format.hangingPunctuation === true,
                  onSelect: () =>
                    setFormat({ hangingPunctuation: format.hangingPunctuation ? null : true }),
                },
                {
                  id: 'document.allow-latin-wrap',
                  label: t('document.allowLatinWrap', 'Allow Latin text to wrap mid-word'),
                  checked: format.allowLatinWrap === true,
                  onSelect: () =>
                    setFormat({ allowLatinWrap: format.allowLatinWrap ? null : true }),
                },

                {
                  id: 'document.show-marks',
                  label: t('document.showMarks', 'Show formatting marks'),
                  icon: Pilcrow,
                  shortcut: '⌃⇧8',
                  separatorBefore: true,
                  checked: showMarks,
                  onSelect: toggleShowMarks,
                },
                {
                  id: 'document.sort-header-row',
                  label: t('document.sortHeaderRow', 'Sort: header row stays'),
                  checked: sortHeaderRow,
                  onSelect: () => setSortHeaderRow((value) => !value),
                },
                ...SORT_KEY_TYPES.flatMap((type) =>
                  (['ascending', 'descending'] as const).map((direction) => ({
                    id: `document.sort.${type}.${direction}`,
                    label: `${t('document.sort', 'Sort')} ${t(`document.sortType.${type}`, type)} ${
                      direction === 'ascending'
                        ? t('document.sortAscending', 'ascending')
                        : t('document.sortDescending', 'descending')
                    }`,
                    icon: ArrowDownAZ,
                    onSelect: () => sortBlocks(type, direction),
                  })),
                ),
                {
                  id: 'document.tab-stops.clear',
                  label: t('document.tabStopsClear', 'Tab stops: default interval'),
                  separatorBefore: true,
                  checked: !format.tabStops?.length,
                  onSelect: () => setFormat({ tabStops: null }),
                },
                ...TAB_STOP_ALIGNMENTS.flatMap((alignment: TabStopAlignment) =>
                  TAB_STOP_PRESETS_CM.map((cm) => ({
                    id: `document.tab-stop.${alignment}.${cm}`,
                    label: `${t('document.tabStopAdd', 'Add tab stop')} ${cm}cm (${alignment})`,
                    checked: Boolean(
                      format.tabStops?.some(
                        (stop) => stop.positionCm === cm && stop.alignment === alignment,
                      ),
                    ),
                    onSelect: () =>
                      setFormat({
                        tabStops: [
                          ...(format.tabStops ?? []).filter((stop) => stop.positionCm !== cm),
                          { positionCm: cm, alignment, leader: 'none' as TabLeader },
                        ].sort((a, b) => a.positionCm - b.positionCm),
                      }),
                  })),
                ),
                ...TAB_LEADERS.map((leader: TabLeader) => ({
                  id: `document.tab-leader.${leader}`,
                  label: `${t('document.tabLeader', 'Tab leader')}: ${leader}`,
                  checked: Boolean(
                    format.tabStops?.length &&
                      format.tabStops.every((stop) => stop.leader === leader),
                  ),
                  onSelect: () =>
                    format.tabStops?.length &&
                    setFormat({
                      tabStops: format.tabStops.map((stop) => ({ ...stop, leader })),
                    }),
                })),
              ],
            };
          })(),
          {
            id: 'document.link',
            label: t('document.link', 'Link'),
            icon: toolbarAnimatedIcon(LinkIcon),
            checked: editor.isActive('link') || linksTab === 'hyperlink',
            separatorBefore: true,
            shortcut: 'Ctrl+K',
            onSelect: () => setLinksTab((open) => (open === 'hyperlink' ? null : 'hyperlink')),
          },
          {
            id: 'document.image',
            label: t('document.image', 'Insert image'),
            icon: ImagePlus,
            checked: toolBar === 'picture' || editor.isActive('image'),
            onSelect: () => setToolBar((open) => (open === 'picture' ? null : 'picture')),
          },
          {
            id: 'document.table',
            label: t('document.table', 'Insert table'),
            icon: TableIcon,
            checked: editor.isActive('table'),
            onSelect: () => setToolBar((open) => (open === 'table' ? null : 'table')),
          },
          {
            id: 'document.horizontal-rule',
            label: t('document.horizontalRule', 'Horizontal rule'),
            icon: Minus,
            onSelect: () => chain().setHorizontalRule().run(),
          },
          {
            id: 'document.layout',
            label: t('document.layout', 'Layout'),
            icon: FilePlus2,
            submenu: (
              [
                ['page-setup', t('document.layoutPageSetup', 'Page Setup')],
                ['columns', t('document.layoutColumns', 'Columns')],
                ['breaks', t('document.layoutBreaks', 'Breaks')],
                ['line-numbers', t('document.layoutLineNumbers', 'Line Numbers')],
                ['hyphenation', t('document.layoutHyphenation', 'Hyphenation')],
                ['paragraph', t('document.layoutParagraph', 'Paragraph')],
                ['arrange', t('document.arrange', 'Arrange')],
              ] as Array<[LayoutTab, string]>
            ).map(([id, label]) => ({
              id: `document.layout.${id}`,
              label,
              checked: layoutTab === id,
              onSelect: () => setLayoutTab(id),
            })),
          },
          {
            id: 'document.print',
            label: t('document.printTitle', 'Print'),
            icon: FilePlus2,
            shortcut: 'Ctrl+P',
            checked: printOpen,
            onSelect: () => setPrintOpen((open) => !open),
          },
          {
            id: 'document.review',
            label: t('document.review', 'Review'),
            icon: FilePlus2,
            submenu: (
              [
                ['comments', t('document.reviewComments', 'Comments')],
                ['tracking', t('document.reviewTracking', 'Tracking')],
                ['thesaurus', t('document.reviewThesaurus', 'Thesaurus')],
                ['word-count', t('document.wordCountTitle', 'Word count')],
              ] as Array<['comments' | 'tracking' | 'thesaurus' | 'word-count', string]>
            )
              .map(([id, label]) => ({
                id: `document.review.${id}`,
                label,
                checked: reviewTab === id,
                onSelect: () => setReviewTab(id),
              }))
              .concat([
                {
                  id: 'document.review.accessibility',
                  label: t('document.a11yTitle', 'Accessibility'),
                  checked: accessibilityOpen,
                  onSelect: () => setAccessibilityOpen((open) => !open),
                },
              ]),
          },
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
                label: t('document.shortcuts', 'Keyboard shortcuts'),
                checked: shortcutsOpen,
                onSelect: () => setShortcutsOpen((open) => !open),
              },
              {
                id: 'document.view.macros',
                label: t('document.macros', 'Macros'),
                checked: macrosOpen,
                onSelect: () => setMacrosOpen((open) => !open),
              },
              {
                id: 'document.view.collaboration',
                label: t('document.collaboration', 'Collaboration'),
                checked: collaborationOpen,
                onSelect: () => setCollaborationOpen((open) => !open),
              },
              {
                id: 'document.view.formats',
                label: t('document.formats', 'File formats'),
                checked: formatsOpen,
                onSelect: () => setFormatsOpen((open) => !open),
              },
              {
                id: 'document.view.coreEditing',
                label: t('document.coreEditing', 'Core editing'),
                checked: coreEditingOpen,
                onSelect: () => setCoreEditingOpen((open) => !open),
              },
              {
                id: 'document.view.backstage',
                label: t('document.backstage', 'File'),
                checked: backstageOpen,
                onSelect: () => setBackstageOpen((open) => !open),
              },
              {
                id: 'document.view.verification',
                label: t('document.verification', 'Verification'),
                checked: verificationOpen,
                onSelect: () => setVerificationOpen((open) => !open),
              },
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
      {linksTab && editor ? (
        <DocumentLinksBar
          key={linksTab}
          editor={editor}
          initialTab={linksTab}
          onClose={() => setLinksTab(null)}
        />
      ) : null}
      {editingOpen && editor ? (
        <DocumentEditingBar
          editor={editor}
          options={autoCorrectOptions}
          onOptions={(options) => {
            setAutoCorrectOptions(options);
            saveAutoCorrectOptions(options);
          }}
          userAutoText={userAutoText}
          onUserAutoText={(entries) => {
            setUserAutoText(entries);
            saveUserAutoText(entries);
          }}
          onAutoFormat={() => autoFormatDocument(editor, autoCorrectRef.current)}
          onClose={() => setEditingOpen(false)}
        />
      ) : null}
      {dictateOpen && editor ? (
        <DocumentDictateBar editor={editor} onClose={() => setDictateOpen(false)} />
      ) : null}
      {editorPaneOpen && editor ? (
        <DocumentEditorBar editor={editor} onClose={() => setEditorPaneOpen(false)} />
      ) : null}
      {reviewTab && editor ? (
        <DocumentReviewBar
          key={reviewTab}
          editor={editor}
          initialTab={reviewTab}
          onClose={() => setReviewTab(null)}
        />
      ) : null}
      {viewOpen && editor ? (
        <DocumentViewBar
          editor={editor}
          settings={viewSettings}
          onSettings={setViewSettings}
          zoom={zoom}
          onZoom={(value) => setZoom(clampZoom(value))}
          onClose={() => setViewOpen(false)}
        />
      ) : null}
      {accessibilityOpen && editor ? (
        <DocumentAccessibilityBar editor={editor} onClose={() => setAccessibilityOpen(false)} />
      ) : null}
      {printOpen && editor ? (
        <DocumentPrintBar
          editor={editor}
          pageSetup={pageSetup}
          pageCount={viewStatus.pages}
          currentPage={viewStatus.page}
          onClose={() => setPrintOpen(false)}
        />
      ) : null}
      {shortcutsOpen && editor ? (
        <DocumentShortcutsBar onRun={runShortcut} onClose={() => setShortcutsOpen(false)} />
      ) : null}
      {keytipsOpen ? (
        <div
          className="flex flex-wrap gap-1 border-b border-border px-3 py-1"
          role="toolbar"
          aria-label={t('document.shortcutsKeytips', 'Ribbon keytips')}
        >
          {SHORTCUT_CATEGORIES.map((category, index) => (
            <span key={category} className="rounded border border-border px-1 text-xs">
              <kbd className="font-semibold">
                {keytipsFor(SHORTCUT_CATEGORIES.map((value) => value))[index]}
              </kbd>{' '}
              {t(`document.shortcutCategory.${category}`, category)}
            </span>
          ))}
        </div>
      {shortcutsOpen ? <DocumentShortcutsBar onClose={() => setShortcutsOpen(false)} /> : null}
      {macrosOpen && editor ? (
        <DocumentMacrosBar editor={editor} onClose={() => setMacrosOpen(false)} />
      {collaborationOpen && editor ? (
        <DocumentCollaborationBar editor={editor} onClose={() => setCollaborationOpen(false)} />
      {formatsOpen && editor ? (
        <DocumentFormatsBar editor={editor} onClose={() => setFormatsOpen(false)} />
      {coreEditingOpen && editor ? (
        <DocumentCoreEditingBar editor={editor} onClose={() => setCoreEditingOpen(false)} />
      {verificationOpen ? (
        <DocumentVerificationBar onClose={() => setVerificationOpen(false)} />
      {backstageOpen && editor ? (
        <DocumentBackstageBar
          editor={editor}
          onClose={() => setBackstageOpen(false)}
          onOpenBar={(id) => {
            if (id === 'formats') setFormatsOpen(true);
            else if (id === 'accessibility') setAccessibilityOpen(true);
            else if (id === 'print') setPrintOpen(true);
            else if (id === 'collaboration') setCollaborationOpen(true);
            else if (id === 'macros') setMacrosOpen(true);
            else if (id === 'shortcuts') setShortcutsOpen(true);
            else if (id === 'verification') setVerificationOpen(true);
            else if (id === 'coreEditing') setCoreEditingOpen(true);
          }}
        />
      ) : null}
      {insertOpen && editor ? (
        <DocumentInsertBar editor={editor} onClose={() => setInsertOpen(false)} />
      ) : null}
      {fieldsOpen && editor ? (
        <DocumentFieldsBar
          editor={editor}
          settings={fieldsSettings}
          onSettings={setFieldsSettings}
          onClose={() => setFieldsOpen(false)}
        />
      ) : null}
      {contentControlsOpen && editor ? (
        <DocumentContentControlsBar editor={editor} onClose={() => setContentControlsOpen(false)} />
      ) : null}
      {effectiveStyles.length ? <style>{customStyleCssRules(effectiveStyles)}</style> : null}
      {findMode && editor ? (
        <DocumentFindBar
          editor={editor}
          mode={findMode}
          onModeChange={setFindMode}
          onClose={() => setFindMode(null)}
          customStyles={customStyles}
        />
      ) : null}
      {toolBar === 'highlight' ? (
        <div className="flex shrink-0 flex-wrap items-start gap-3 border-b border-border bg-(--shell-background) px-2 py-2">
          <div className="flex max-w-56 flex-wrap gap-1">
            {HIGHLIGHT_COLOURS.map(([name, colour]) => (
              <button
                key={colour}
                type="button"
                aria-label={t(`document.highlightColour.${name}`, name)}
                className="size-6 cursor-pointer rounded-sm border border-border"
                style={{ background: colour }}
                onClick={() => {
                  chain().setHighlight({ color: colour }).run();
                  setToolBar(null);
                }}
              />
            ))}
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1 text-xs"
              onClick={() => {
                chain().unsetHighlight().run();
                setToolBar(null);
              }}
            >
              {t('document.noHighlight', 'No highlight')}
            </Button>
          </div>
          <HexColorPicker color={customHighlight} onChange={setCustomHighlight} />
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1">
              <span
                className="size-6 rounded-sm border border-border"
                style={{ background: customHighlight }}
              />
              <Input
                value={customHighlight}
                aria-label={t('document.customHighlight', 'Custom colour…')}
                className="h-7 w-24 font-mono text-xs"
                onChange={(event) => setCustomHighlight(event.target.value)}
              />
            </div>
            <Button
              size="sm"
              className="h-7 text-xs"
              disabled={!/^#[0-9a-f]{6}$/i.test(customHighlight)}
              onClick={() => {
                chain().setHighlight({ color: customHighlight.toLowerCase() }).run();
                setToolBar(null);
              }}
            >
              {t('document.apply', 'Apply')}
            </Button>
          </div>
          <span className="flex-1" />
          <Button
            size="sm"
            variant="ghost"
            className="size-7 p-0"
            aria-label={t('document.close', 'Close')}
            onClick={() => setToolBar(null)}
          >
            <HoverAnimatedIcon icon={XIcon} size={16} />
          </Button>
        </div>
      ) : null}
      {toolBar === 'colour' ? (
        <div className="flex shrink-0 items-center gap-3 border-b border-border bg-(--shell-background) px-2 py-2">
          <HexColorPicker color={customColour} onChange={setCustomColour} />
          <div className="flex items-center gap-1">
            <span
              className="size-6 rounded-sm border border-border"
              style={{ background: customColour }}
            />
            <Input
              value={customColour}
              aria-label={t('document.customColour', 'Custom colour…')}
              className="h-7 w-24 font-mono text-xs"
              onChange={(event) => setCustomColour(event.target.value)}
            />
          </div>
          <Button
            size="sm"
            className="h-7 text-xs"
            disabled={!/^#[0-9a-f]{6}$/i.test(customColour)}
            onClick={() => {
              chain().setMark('textColour', { color: customColour.toLowerCase() }).run();
              setToolBar(null);
            }}
          >
            {t('document.apply', 'Apply')}
          </Button>
          <span className="flex-1" />
          <Button
            size="sm"
            variant="ghost"
            className="size-7 p-0"
            aria-label={t('document.close', 'Close')}
            onClick={() => setToolBar(null)}
          >
            <HoverAnimatedIcon icon={XIcon} size={16} />
          </Button>
        </div>
      ) : null}
      {toolBar === 'font' ? (
        <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border bg-(--shell-background) px-2">
          <Input
            value={customFamily}
            autoFocus
            placeholder={t('document.fontFamilyPlaceholder', 'Font family…')}
            aria-label={t('document.fontFamily', 'Font')}
            className="h-7 max-w-56 text-xs"
            onChange={(event) => setCustomFamily(event.target.value)}
          />
          <OptionalNumericInput
            id="document-custom-font-size"
            value={customSize ? Number(customSize) : null}
            min={1}
            max={1638}
            step={0.5}
            unit="pt"
            aria-label={t('document.fontSize', 'Font size')}
            className="h-7 w-20 text-xs"
            onChange={(next) => setCustomSize(next === null ? '' : String(next))}
          />
          <Button
            size="sm"
            className="h-7 text-xs"
            onClick={() => {
              const format = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
              const next = normalizeCharacterFormat({
                ...format,
                fontFamily: customFamily.trim() || null,
                fontSizePt: customSize ? Number(customSize) : null,
              });
              if (isEmptyCharacterFormat(next)) chain().unsetMark('characterFormat').run();
              else chain().setMark('characterFormat', next).run();
              setToolBar(null);
            }}
          >
            {t('document.apply', 'Apply')}
          </Button>
          <span className="flex-1" />
          <Button
            size="sm"
            variant="ghost"
            className="size-7 p-0"
            aria-label={t('document.close', 'Close')}
            onClick={() => setToolBar(null)}
          >
            <HoverAnimatedIcon icon={XIcon} size={16} />
          </Button>
        </div>
      ) : null}
      {toolBar === 'character-layout' ? (
        <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border bg-(--shell-background) px-2">
          <Input
            value={rubyDraft}
            autoFocus
            placeholder={t('document.phoneticGuidePlaceholder', 'Phonetic guide (ruby)…')}
            aria-label={t('document.phoneticGuide', 'Phonetic guide')}
            className="h-7 max-w-56 text-xs"
            onChange={(event) => setRubyDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setToolBar(null);
            }}
          />
          <OptionalNumericInput
            id="document-fit-text-width"
            value={fitDraft ? Number(fitDraft) : null}
            min={0.1}
            max={50}
            step={0.1}
            unit="cm"
            aria-label={t('document.fitTextWidth', 'Fit text width (cm)')}
            className="h-7 w-20 text-xs"
            onChange={(next) => setFitDraft(next === null ? '' : String(next))}
          />
          <Button
            size="sm"
            className="h-7 text-xs"
            onClick={() => {
              const format = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
              const next = normalizeCharacterFormat({
                ...format,
                rubyText: rubyDraft.trim() || null,
                rubyAlign: rubyDraft.trim() ? (format.rubyAlign ?? 'center') : null,
                fitTextWidthCm: fitDraft ? Number(fitDraft) : null,
              });
              if (isEmptyCharacterFormat(next)) chain().unsetMark('characterFormat').run();
              else chain().setMark('characterFormat', next).run();
              setToolBar(null);
            }}
          >
            {t('document.apply', 'Apply')}
          </Button>
          <span className="flex-1" />
          <Button
            size="sm"
            variant="ghost"
            className="size-7 p-0"
            aria-label={t('document.close', 'Close')}
            onClick={() => setToolBar(null)}
          >
            <HoverAnimatedIcon icon={XIcon} size={16} />
          </Button>
        </div>
      ) : null}
      {toolBar === 'table' && editor ? (
        <DocumentTableBar editor={editor} onClose={() => setToolBar(null)} />
      ) : null}
      {toolBar === 'picture' && editor ? (
        <DocumentPictureBar editor={editor} onClose={() => setToolBar(null)} />
      ) : null}
      {chartOpen && editor ? (
        <DocumentChartBar editor={editor} onClose={() => setChartOpen(false)} />
      ) : null}
      {designTab && onPageSetup ? (
        <DocumentDesignBar
          key={designTab}
          pageSetup={pageSetup}
          initialTab={designTab}
          onPageSetup={onPageSetup}
          onOpenHeaderFooter={() => {
            setDesignTab(null);
            setHeaderFooterTab('header');
          }}
          onClose={() => setDesignTab(null)}
        />
      ) : null}
      {headerFooterTab && onPageSetup ? (
        <DocumentHeaderFooterBar
          pageSetup={pageSetup}
          title={documentTitle ?? ''}
          initialTab={headerFooterTab}
          onPageSetup={onPageSetup}
          onClose={() => setHeaderFooterTab(null)}
        />
      ) : null}
      {layoutTab && editor && onPageSetup ? (
        <DocumentLayoutBar
          key={layoutTab}
          editor={editor}
          pageSetup={pageSetup}
          initialTab={layoutTab}
          onPageSetup={onPageSetup}
          onClose={() => setLayoutTab(null)}
        />
      ) : null}
      {smartArtOpen && editor ? (
        <DocumentSmartArtBar editor={editor} onClose={() => setSmartArtOpen(false)} />
      ) : null}
      {mailingsOpen && editor ? (
        <DocumentMailingsBar editor={editor} onClose={() => setMailingsOpen(false)} />
      ) : null}
      {drawOpen && editor ? (
        <DocumentDrawBar editor={editor} onClose={() => setDrawOpen(false)} />
      ) : null}
      {shortcutsOpen ? <DocumentShortcutsBar onClose={() => setShortcutsOpen(false)} /> : null}
      {referencesTab && editor ? (
        <DocumentReferencesBar
          key={referencesTab}
          editor={editor}
          initialTab={referencesTab}
          onClose={() => setReferencesTab(null)}
        />
      ) : null}
      {symbolsTab && editor ? (
        <DocumentSymbolsBar
          key={symbolsTab}
          editor={editor}
          initialTab={symbolsTab}
          autoCorrectOptions={autoCorrectOptions}
          onAutoCorrectOptions={(options) => {
            setAutoCorrectOptions(options);
            saveAutoCorrectOptions(options);
          }}
          onClose={() => setSymbolsTab(null)}
        />
      ) : null}
      {shapesTab && editor ? (
        <DocumentShapesBar
          key={shapesTab}
          editor={editor}
          initialTab={shapesTab}
          onClose={() => setShapesTab(null)}
        />
      ) : null}
      {textTab && editor ? (
        <DocumentTextBar
          key={textTab}
          editor={editor}
          initialTab={textTab}
          documentTitle={documentTitle}
          onClose={() => setTextTab(null)}
        />
      ) : null}
      {toolBar === 'zoom' ? (
        <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border bg-(--shell-background) px-2">
          <span className="text-xs text-muted-foreground">{ZOOM_MIN}%</span>
          <Slider
            className="w-56"
            min={ZOOM_MIN}
            max={ZOOM_MAX}
            step={5}
            value={[zoom]}
            aria-label={t('document.zoom', 'Zoom')}
            onValueChange={(value) =>
              setZoom(clampZoom(Array.isArray(value) ? (value[0] ?? 100) : value))
            }
          />
          <span className="text-xs text-muted-foreground">{ZOOM_MAX}%</span>
          <div className="flex items-center gap-0.5">
            <NumericInput
              id="document-zoom-percent"
              min={ZOOM_MIN}
              max={ZOOM_MAX}
              step={5}
              unit="%"
              value={zoom}
              aria-label={t('document.zoomPercent', 'Zoom percentage')}
              className="h-7 w-16 text-xs"
              onChange={(next) => setZoom(clampZoom(next))}
            />
          </div>
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setZoom(100)}>
            100%
          </Button>
          <span className="flex-1" />
          <Button
            size="sm"
            variant="ghost"
            className="size-7 p-0"
            aria-label={t('document.close', 'Close')}
            onClick={() => setToolBar(null)}
          >
            <HoverAnimatedIcon icon={XIcon} size={16} />
          </Button>
        </div>
      ) : null}
      {editor &&
      [
        'image',
        'documentShape',
        'documentDrawing',
        'documentChart',
        'documentSmartArt',
        'table',
      ].some((type) => editor.isActive(type)) ? (
        <div className="relative">
          <Button
            size="sm"
            variant="secondary"
            className="absolute right-3 top-2 z-10 h-6 px-2 text-xs shadow"
            onClick={() => setLayoutTab('arrange')}
          >
            {t('document.arrangeLayoutOptions', 'Layout Options')}
          </Button>
        </div>
      ) : null}
      {/* Page surface */}
      <div
        role="application"
        aria-label={t('document.pageSurface', 'Document page')}
        className={`min-h-0 flex-1 overflow-auto px-6 py-6 ${viewSettings.mode === 'focus' ? 'bg-black' : viewSettings.mode === 'web' ? 'bg-background' : 'bg-muted/40'}`}
        onWheel={(event) => {
          if (event.ctrlKey || event.metaKey) {
            event.preventDefault();
            setZoom((value) => clampZoom(value + (event.deltaY < 0 ? 10 : -10)));
          }
        }}
        onKeyDown={(event) => {
          setCapsLock(event.getModifierState?.('CapsLock') ?? false);
          setNumLock(event.getModifierState?.('NumLock') ?? false);
        }}
      >
        {viewSettings.rulers ? (
          <div
            aria-hidden
            className="mx-auto flex justify-between text-[9px] text-muted-foreground"
            style={{ width: `min(100%, ${PAPER_WIDTH_CM[pageSetup.paper]}cm)` }}
          >
            {rulerTicks(PAPER_WIDTH_CM[pageSetup.paper]).map((tick) => (
              <span key={tick.cm} className={tick.major ? '' : 'opacity-40'}>
                {tick.label ?? '|'}
              </span>
            ))}
          </div>
        ) : null}
        <div className={viewSettings.split ? 'grid grid-cols-2 gap-4' : undefined}>
          <div
            className={`dockflow-doc-page dockflow-doc-editor relative mx-auto rounded-sm${showMarks ? ' dockflow-doc-show-marks' : ''} dockflow-doc-view-${viewSettings.mode}${viewSettings.mode === 'outline' && !viewSettings.outlineShowFormatting ? ' dockflow-doc-outline-plain' : ''}${viewSettings.mode === 'outline' && viewSettings.outlineFirstLineOnly ? ' dockflow-doc-outline-first-line' : ''}`}
            style={
              {
                width:
                  viewSettings.mode === 'web' || viewSettings.mode === 'draft'
                    ? '100%'
                    : viewSettings.mode === 'immersive'
                      ? `min(100%, ${immersive.columnWidthCh}ch)`
                      : viewSettings.mode === 'read'
                        ? 'min(100%, 1100px)'
                        : `min(100%, ${resolveLayout(pageSetup, { widthCm: PAPER_WIDTH_CM[pageSetup.paper], heightCm: PAPER_WIDTH_CM[pageSetup.paper] * 1.414 }).widthCm}cm)`,
                padding:
                  viewSettings.mode === 'web' || viewSettings.mode === 'draft'
                    ? '1rem'
                    : `${pageSetup.marginCm + (pageSetup.gutterPosition === 'top' ? (pageSetup.gutterCm ?? 0) : 0)}cm ${pageSetup.marginCm}cm ${pageSetup.marginCm}cm ${pageSetup.marginCm + (pageSetup.gutterPosition !== 'top' ? (pageSetup.gutterCm ?? 0) : 0)}cm`,
                fontFamily:
                  viewSettings.draftFont && viewSettings.mode === 'draft'
                    ? 'ui-monospace, monospace'
                    : pageSetup.fontFamily,
                fontSize: `${pageSetup.fontSizePt * (viewSettings.mode === 'read' ? viewSettings.readTextSize / 100 : 1)}pt`,
                zoom: zoom / 100,
                background: pageBackground,
                color: pageColour,
                backgroundImage: viewSettings.gridlines
                  ? `linear-gradient(to right, rgb(127 127 127 / 0.18) 1px, transparent 1px), linear-gradient(to bottom, rgb(127 127 127 / 0.18) 1px, transparent 1px)`
                  : undefined,
                backgroundSize: viewSettings.gridlines
                  ? `${viewSettings.grid.spacingCm}cm ${viewSettings.grid.spacingCm}cm`
                  : undefined,
                backgroundPosition: viewSettings.gridlines
                  ? `${viewSettings.grid.originXCm}cm ${viewSettings.grid.originYCm}cm`
                  : undefined,
                lineHeight: viewSettings.mode === 'immersive' ? immersive.lineHeight : undefined,
                letterSpacing:
                  viewSettings.mode === 'immersive' ? `${immersive.letterSpacingEm}em` : undefined,
                marginLeft: viewSettings.verticalRuler ? '1.5rem' : undefined,
                ...(design
                  ? {
                      ...designCssVariables(design),
                      color: pageColour ?? design.colours.text,
                      background:
                        pageBackground ??
                        (pageBackgroundCss(design.pageBackground) || design.colours.background),
                    }
                  : {}),
              } as CSSProperties
              } as React.CSSProperties
            }
          >
            {design && design.watermark.kind === 'text' ? (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
              >
                <span
                  style={{
                    fontFamily: design.watermark.fontFamily,
                    fontSize: `${design.watermark.sizePt}pt`,
                    color: design.watermark.colour,
                    opacity: design.watermark.opacity,
                    transform:
                      design.watermark.layout === 'diagonal' ? 'rotate(-45deg)' : undefined,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {design.watermark.text}
                </span>
              </div>
            ) : null}
            {design && design.watermark.kind === 'picture' && design.watermark.picture ? (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
              >
                <img
                  src={design.watermark.picture}
                  alt=""
                  style={{
                    width: `${design.watermark.scale * 100}%`,
                    opacity: design.watermark.opacity,
                    filter: design.watermark.washout ? 'grayscale(1) brightness(1.6)' : undefined,
                  }}
                />
              </div>
            ) : null}
            {design && pageBorderCss(design.pageBorder) ? (
              <div
                aria-hidden
                className="pointer-events-none absolute"
                style={{
                  inset: `${pageBorderCss(design.pageBorder)?.insetPt}pt`,
                  border: pageBorderCss(design.pageBorder)?.border,
                  outline: pageBorderCss(design.pageBorder)?.outline,
                }}
              >
                {design.pageBorder.style === 'art' ? (
                  <span
                    className="absolute inset-x-0 -top-3 overflow-hidden text-center text-xs tracking-[0.5em]"
                    style={{ color: design.pageBorder.colour }}
                  >
                    {borderArtGlyph(design.pageBorder.art).repeat(40)}
                  </span>
                ) : null}
              </div>
            ) : null}
            {(() => {
              const resolved = resolveHeaderFooter(headerFooterConfig(pageSetup), {
                page: 1,
                title: documentTitle ?? '',
              });
              const zoneRow = (zones: typeof resolved.header, className: string) =>
                zones.left || zones.center || zones.right ? (
                  <div
                    className={`grid grid-cols-[1fr_auto_1fr] text-[0.85em] opacity-60 ${className}`}
                  >
                    {borderArtGlyph(design.pageBorder.art).repeat(40)}
                  </span>
                ) : null}
              </div>
            ) : null}
            <div className="relative">
              {(() => {
                const resolved = resolveHeaderFooter(headerFooterConfig(pageSetup), {
                  page: 1,
                  title: documentTitle ?? '',
                });
                const zoneRow = (zones: typeof resolved.header, className: string) =>
                  zones.left || zones.center || zones.right ? (
                    <div
                      className={`grid grid-cols-[1fr_auto_1fr] text-[0.85em] opacity-60 ${className}`}
                    >
                      <span>{zones.left}</span>
                      <span className="text-center">{zones.center}</span>
                      <span className="text-right">{zones.right}</span>
                    </div>
                  ) : null}
                  {zoneRow(resolved.header, 'mb-6')}
                  <div className="relative">
                  ) : null;
                return (
                  <>
                    {resolved.marginPageNumber ? (
                      <div
                        className={`text-[0.85em] opacity-60 ${resolved.marginSide === 'right' ? 'text-right' : ''}`}
                      >
                        {resolved.marginPageNumber}
                      </div>
                    ) : null}
                    {zoneRow(resolved.header, 'mb-6')}
                    <div
                      style={{
                        columnCount:
                          viewSettings.mode === 'read'
                            ? viewSettings.readColumns
                            : resolveLayout(pageSetup).columns.count,
                        columnGap: `${resolveLayout(pageSetup).columns.spacingCm}cm`,
                        columnRule: resolveLayout(pageSetup).columns.lineBetween
                          ? '1px solid currentColor'
                          : undefined,
                        hyphens:
                          resolveLayout(pageSetup).hyphenation.mode === 'automatic'
                            ? 'auto'
                            : 'manual',
                      }}
                    >
                      <EditorContent editor={editor} />
                    </div>
                  </div>
                  {zoneRow(resolved.footer, 'mt-6')}
                </>
              );
            })()}
                    {zoneRow(resolved.footer, 'mt-6')}
                  </>
                );
              })()}
            </div>
          </div>
          {viewSettings.split ? (
            <aside
              className="dockflow-doc-page mx-auto overflow-auto rounded-sm p-6"
              style={{ background: pageBackground, color: pageColour, zoom: zoom / 100 }}
              aria-label={t('document.viewSplitPane', 'Split view (same document)')}
            >
              {viewEntries.map((entry) => (
                <p
                  key={entry.index}
                  style={{
                    fontWeight: entry.level ? 700 : undefined,
                    fontSize: entry.level ? `${1.6 - entry.level * 0.1}em` : undefined,
                  }}
                >
                  {entry.text || '\u00a0'}
                </p>
              ))}
            </aside>
          ) : null}
        </div>
      </div>
      <div className="flex h-7 shrink-0 flex-wrap items-center gap-3 border-t border-border bg-(--shell-background) px-2 text-[11px] text-muted-foreground">
        {VIEW_MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            className={
              viewSettings.mode === mode ? 'font-semibold text-foreground capitalize' : 'capitalize'
            }
            onClick={() => setViewSettings((v) => ({ ...v, mode }))}
          >
            {t(`document.viewMode.${mode}`, mode)}
          </button>
        ))}
        {viewSettings.statusItems.includes('page') ? (
          <span>
            {t('document.viewPage', 'Page')} {viewStatus.page} / {viewStatus.pages}
          </span>
        ) : null}
        {viewSettings.statusItems.includes('words') ? (
          <button type="button" onClick={() => setReviewTab('word-count')}>
            {viewStatus.words} {t('document.words', 'words')}
          </button>
        ) : null}
        {viewSettings.statusItems.includes('proofing') ? (
          <button type="button" onClick={() => setEditorPaneOpen(true)}>
            {t('document.proofing', 'Proofing')}: {viewStatus.proofingIssues}
          </button>
        ) : null}
        <button type="button" onClick={() => setAccessibilityOpen((open) => !open)}>
          {t('document.a11yTitle', 'Accessibility')}
        </button>
        <button type="button" onClick={() => setPrintOpen((open) => !open)}>
          {t('document.printTitle', 'Print')}
        </button>
        {viewSettings.statusItems.includes('language') ? <span>{viewStatus.language}</span> : null}
        {viewSettings.statusItems.includes('track-changes') ? (
          <span>
            {t('document.trackChanges', 'Track changes')}:{' '}
            {viewStatus.trackChanges ? t('document.on', 'on') : t('document.off', 'off')}
          </span>
        ) : null}
        {viewSettings.statusItems.includes('section') ? (
          <span>
            {t('document.section', 'Section')} {viewStatus.section}
          </span>
        ) : null}
        {viewSettings.statusItems.includes('line-column') ? (
          <span>
            {t('document.line', 'Line')} {viewStatus.line}, {t('document.column', 'Column')}{' '}
            {viewStatus.column}
          </span>
        ) : null}
        {viewSettings.statusItems.includes('locks') ? (
          <span>
            Caps {viewStatus.capsLock ? 'on' : 'off'} · Num {viewStatus.numLock ? 'on' : 'off'}
          </span>
        ) : null}
        <span className="flex-1" />
        <button type="button" onClick={() => setZoom((v) => clampZoom(v - 10))}>
          −
        </button>
        <button type="button" onClick={() => setToolBar('zoom')}>
          {zoom}%
        </button>
        <button type="button" onClick={() => setZoom((v) => clampZoom(v + 10))}>
          +
        </button>
      </div>
    </div>
  );
}
            author: localStorage.getItem(REVIEW_AUTHOR_KEY) ?? 'Patrik',
            <HoverAnimatedIcon icon={XIcon} size={16} />
            <HoverAnimatedIcon icon={XIcon} size={16} />
            <HoverAnimatedIcon icon={XIcon} size={16} />
            <HoverAnimatedIcon icon={XIcon} size={16} />
            <HoverAnimatedIcon icon={XIcon} size={16} />
      <section
            <section
            </section>
      </section>

import { TableKit } from '@tiptap/extension-table';

  type DocumentReferencesTab,
  DocumentReferencesBar,
} from '@/components/document/DocumentReferencesBar';

import { REFERENCE_NODES } from '@/components/document/references-extension';

  const [referencesTab, setReferencesTab] = useState<DocumentReferencesTab | null>(null);
      ...REFERENCE_NODES,
      TableKit.configure({ resizable: true }),
                id: 'document.references.contents',
                label: t('document.refContents', 'Contents'),
                checked: referencesTab === 'contents',
                onSelect: () => setReferencesTab('contents'),
                id: 'document.references.footnote',
                label: t('document.refFootnote', 'Footnote'),
                shortcut: 'Ctrl+Alt+F',
                checked: referencesTab === 'footnotes',
                onSelect: () => setReferencesTab('footnotes'),
                id: 'document.references.citations',
                label: t('document.refCitations', 'Citations'),
                checked: referencesTab === 'citations',
                onSelect: () => setReferencesTab('citations'),
                id: 'document.references.caption',
                label: t('document.refCaptions', 'Captions'),
                checked: referencesTab === 'captions',
                onSelect: () => setReferencesTab('captions'),
                id: 'document.references.index',
                label: t('document.refIndex', 'Index'),
                shortcut: 'Alt+Shift+X',
                checked: referencesTab === 'index',
                onSelect: () => setReferencesTab('index'),
                id: 'document.references.authorities',
                label: t('document.refAuthorities', 'Authorities'),
                shortcut: 'Alt+Shift+I',
                checked: referencesTab === 'authorities',
                onSelect: () => setReferencesTab('authorities'),
      {referencesTab && editor ? (
        <DocumentReferencesBar
          key={referencesTab}
          initialTab={referencesTab}
          onClose={() => setReferencesTab(null)}
      <div className="min-h-0 flex-1 overflow-auto bg-muted/40 px-6 py-6">
        <div
          className={`dockflow-doc-page dockflow-doc-editor mx-auto rounded-sm${showMarks ? ' dockflow-doc-show-marks' : ''}`}
          style={{
            width: `min(100%, ${PAPER_WIDTH_CM[pageSetup.paper]}cm)`,
            padding: `${pageSetup.marginCm}cm`,
            fontFamily: pageSetup.fontFamily,
            fontSize: `${pageSetup.fontSizePt}pt`,
            zoom: zoom / 100,
        >
          {(() => {
            const resolved = resolveHeaderFooter(headerFooterConfig(pageSetup), {
              page: 1,
              title: documentTitle ?? '',
            const zoneRow = (zones: typeof resolved.header, className: string) =>
              zones.left || zones.center || zones.right ? (
                <div
                  className={`grid grid-cols-[1fr_auto_1fr] text-[0.85em] opacity-60 ${className}`}
                  <span>{zones.left}</span>
                  <span className="text-center">{zones.center}</span>
                  <span className="text-right">{zones.right}</span>
                </div>
              ) : null;
            return (
              <>
                {resolved.marginPageNumber ? (
                    className={`text-[0.85em] opacity-60 ${resolved.marginSide === 'right' ? 'text-right' : ''}`}
                    {resolved.marginPageNumber}
                ) : null}
                {zoneRow(resolved.header, 'mb-6')}
                <EditorContent editor={editor} />
                {zoneRow(resolved.footer, 'mt-6')}
              </>
          })()}
              id: `document.review.${id}`,
              checked: reviewTab === id,
              onSelect: () => setReviewTab(id),
            })).concat([
                id: 'document.review.accessibility',
                label: t('document.a11yTitle', 'Accessibility'),
                checked: accessibilityOpen,
                onSelect: () => setAccessibilityOpen((open) => !open),
            ]),
import { type DesignTab, DocumentDesignBar } from '@/components/document/DocumentDesignBar';
  borderArtGlyph,
  designCssVariables,
  designStyleOverrides,
  normalizeDocumentDesign,
  pageBackgroundCss,
  pageBorderCss,
} from '@/lib/document/design';
  const design = pageSetup.design ? normalizeDocumentDesign(pageSetup.design) : null;
  const effectiveStyles = design
    ? [...designStyleOverrides(design), ...customStyles]
    : customStyles;
  const catalogue = styleCatalogue(effectiveStyles);
  const [designTab, setDesignTab] = useState<DesignTab | null>(null);
            id: 'document.design',
            label: t('document.design', 'Design'),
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
      {effectiveStyles.length ? <style>{customStyleCssRules(effectiveStyles)}</style> : null}
            id="document-custom-font-size"
            value={customSize ? Number(customSize) : null}
            min={1}
            max={1638}
            step={0.5}
            unit="pt"
            onChange={(next) => setCustomSize(next === null ? '' : String(next))}
            id="document-fit-text-width"
            value={fitDraft ? Number(fitDraft) : null}
            min={0.1}
            max={50}
            step={0.1}
            unit="cm"
            onChange={(next) => setFitDraft(next === null ? '' : String(next))}
      {designTab && onPageSetup ? (
        <DocumentDesignBar
          key={designTab}
          initialTab={designTab}
          onOpenHeaderFooter={() => {
            setDesignTab(null);
            setHeaderFooterTab('header');
          onClose={() => setDesignTab(null)}
              id="document-zoom-percent"
              min={ZOOM_MIN}
              max={ZOOM_MAX}
              step={5}
              unit="%"
              value={zoom}
              onChange={(next) => setZoom(clampZoom(next))}
            <span className="text-xs text-muted-foreground">%</span>
          className={`dockflow-doc-page dockflow-doc-editor relative mx-auto rounded-sm${showMarks ? ' dockflow-doc-show-marks' : ''}`}
          style={
              width: `min(100%, ${PAPER_WIDTH_CM[pageSetup.paper]}cm)`,
              padding: `$pageSetup.marginCmcm`,
              fontFamily: pageSetup.fontFamily,
              fontSize: `$pageSetup.fontSizePtpt`,
              ...(design
                ? {
                    ...designCssVariables(design),
                    color: design.colours.text,
                    background:
                      pageBackgroundCss(design.pageBackground) || design.colours.background,
                : {}),
            } as React.CSSProperties
          {design && design.watermark.kind === 'text' ? (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
                style={{
                  fontFamily: design.watermark.fontFamily,
                  fontSize: `$design.watermark.sizePtpt`,
                  color: design.watermark.colour,
                  opacity: design.watermark.opacity,
                  transform: design.watermark.layout === 'diagonal' ? 'rotate(-45deg)' : undefined,
                  whiteSpace: 'nowrap',
              >
                {design.watermark.text}
          {design && design.watermark.kind === 'picture' && design.watermark.picture ? (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
              <img
                src={design.watermark.picture}
                alt=""
                style={{
                  width: `$design.watermark.scale * 100%`,
                  opacity: design.watermark.opacity,
                  filter: design.watermark.washout ? 'grayscale(1) brightness(1.6)' : undefined,design && pageBorderCss(design.pageBorder) ? (
            <div
              aria-hidden
              className="pointer-events-none absolute"
              style={{
                inset: `${pageBorderCss(design.pageBorder)?.insetPt}pt`,
                border: pageBorderCss(design.pageBorder)?.border,
                outline: pageBorderCss(design.pageBorder)?.outline,
              {design.pageBorder.style === 'art' ? (
                <span
                  className="absolute inset-x-0 -top-3 overflow-hidden text-center text-xs tracking-[0.5em]"
                  style={{ color: design.pageBorder.colour }}
                  {borderArtGlyph(design.pageBorder.art).repeat(40)}
                </span>
              ) : null}
          <div className="relative">
                  <EditorContent editor={editor} />
    if (editor) applyFieldDisplay(editor, fieldsSettingsRef.current);
            className={`dockflow-doc-page dockflow-doc-editor relative mx-auto rounded-sm${showMarks ? ' dockflow-doc-show-marks' : ''} dockflow-doc-view-${viewSettings.mode}${viewSettings.mode === 'outline' && !viewSettings.outlineShowFormatting ? ' dockflow-doc-outline-plain' : ''}${viewSettings.mode === 'outline' && viewSettings.outlineFirstLineOnly ? ' dockflow-doc-outline-first-line' : ''}`}
                    color: pageColour ?? design.colours.text,
                      pageBackground ??
                      (pageBackgroundCss(design.pageBackground) || design.colours.background),
            } as React.CSSProperties}
import { DocumentShortcutsBar } from '@/components/document/DocumentShortcutsBar';
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const lastEditPositionsRef = useRef<number[]>([]);
  const lastEditCycleRef = useRef(0);
      // Shift+F5 last-edit cycle (Word: last three edit locations).
      const editPos = tr.selection.from;
      const positions = lastEditPositionsRef.current.filter(
        (pos) => Math.abs(pos - editPos) > 1,
      lastEditPositionsRef.current = [editPos, ...positions].slice(0, 3);
      lastEditCycleRef.current = 0;
      // §19 Keyboard Shortcuts (slice 19): formatting, paragraph,
      // styles, insert fields, navigation, view, symbols.
        const mod = event.ctrlKey || event.metaKey;
        const paraType = editor.isActive('heading') ? 'heading' : 'paragraph';
        const paraAttrs = () => normalizeParagraphFormat(editor.getAttributes(paraType));
        const setPara = (attrs: Record<string, unknown>) =>
          editor.chain().focus().updateAttributes(paraType, attrs).run();
        const insertField = (instruction: string, result: string) =>
            .insertContent({ type: 'field', attrs: { instruction, result, locked: false } })
        const insertText = (text: string) => editor.chain().focus().insertContent(text).run();
        let handled = true;
        if (mod && event.shiftKey && event.code === 'KeyW') {
          const current = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
            .setUnderline()
            .setMark('characterFormat', { ...current, underlineStyle: 'single' })
        } else if (mod && event.shiftKey && event.code === 'KeyD') {
          const current = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
            .setUnderline()
            .setMark('characterFormat', { ...current, underlineStyle: 'double' })
        } else if (mod && !event.shiftKey && !event.altKey && event.code === 'Space') {
          editor.chain().focus().unsetAllMarks().run();
        } else if (mod && !event.shiftKey && !event.altKey && event.code === 'KeyQ') {
          setPara(Object.fromEntries(PARAGRAPH_FORMAT_ATTRS.map((attr) => [attr, null])));
        } else if (mod && event.shiftKey && (event.code === 'Period' || event.code === 'Comma')) {
          const current = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
          const size = growFontSize(
            current.fontSizePt ?? 11,
            event.code === 'Period' ? 1 : -1,
            .setMark('characterFormat', { ...current, fontSizePt: size })
        } else if (mod && !event.shiftKey && !event.altKey && ['KeyL','KeyE','KeyR','KeyJ'].includes(event.code)) {
          const align = { KeyL: 'left', KeyE: 'center', KeyR: 'right', KeyJ: 'justify' }[
            event.code
          ] as 'left' | 'center' | 'right' | 'justify';
          editor.chain().focus().setTextAlign(align).run();
        } else if (mod && event.code === 'KeyT') {
          setPara({ firstLineIndentCm: event.shiftKey ? null : -1.27 });
        } else if (mod && !event.shiftKey && ['Digit1','Digit2','Digit5'].includes(event.code)) {
          const multiple = event.code === 'Digit1' ? 1 : event.code === 'Digit2' ? 2 : 1.5;
          setPara({ lineSpacingMode: 'multiple', lineSpacingMultiple: multiple });
        } else if (mod && !event.shiftKey && event.code === 'Digit0') {
          setPara({ spaceBeforePt: paraAttrs().spaceBeforePt ? null : 12 });
        } else if (mod && event.shiftKey && event.code === 'KeyN') {
          editor.chain().focus().setParagraph().updateAttributes('paragraph', { styleId: 'normal' }).run();
        } else if (mod && event.altKey && ['Digit1','Digit2','Digit3'].includes(event.code)) {
          const level = Number(event.code.slice(5)) as 1 | 2 | 3;
            .setHeading({ level })
            .updateAttributes('heading', { styleId: `heading-${level}` })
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
        } else if (event.code === 'F4' && event.shiftKey) {
          setFindMode('find');
        } else if (mod && event.shiftKey && event.code === 'Enter') {
          setPara({ columnBreakBefore: true });
        } else if (event.altKey && event.shiftKey && event.code === 'KeyD') {
          insertField('DATE', new Date().toLocaleDateString());
        } else if (event.altKey && event.shiftKey && event.code === 'KeyT') {
          insertField('TIME', new Date().toLocaleTimeString());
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
          const current = [1, 2, 3, 4, 5, 6].find((level) =>
            editor.isActive('heading', { level }),
          if (current) {
            const next = Math.min(
              6,
              Math.max(1, current + (event.code === 'ArrowRight' ? 1 : -1)),
            ) as 1 | 2 | 3 | 4 | 5 | 6;
              .setHeading({ level: next })
              .updateAttributes('heading', { styleId: `heading-${next}` })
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
          handled = false;
        if (handled) {
                id: 'document.view.shortcuts',
                label: t('document.shortcuts', 'Keyboard shortcuts'),
                checked: shortcutsOpen,
                onSelect: () => setShortcutsOpen((open) => !open),
      {shortcutsOpen ? <DocumentShortcutsBar onClose={() => setShortcutsOpen(false)} /> : null}
      if (styleId.startsWith('heading-')) {
        const level = Number(styleId.slice('heading-'.length)) as 1;
        const current = documentStyle(currentParagraphStyleId(), catalogueRef.current);
        if (current?.next && current.next !== current.id) {
          applyParagraphStyle(current.next);
  }, [editor, applyParagraphStyle, applyCharacterStyle, currentParagraphStyleId]);
              ...catalogue
                .filter((style) => style.kind === 'paragraph' && style.quickStyle && !style.hidden)
              ...catalogue
                .filter((style) => style.kind === 'character' && style.quickStyle && !style.hidden)
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { DocumentMailingsBar } from '@/components/document/DocumentMailingsBar';
import { levelMarker, MULTILEVEL_GALLERY } from '@/lib/document/lists';
            id: 'document.references',
            label: t('document.references', 'References'),
            style={
                width:
                  viewSettings.mode === 'web' || viewSettings.mode === 'draft'
                    ? '100%'
                    : viewSettings.mode === 'immersive'
                      ? `min(100%, ${immersive.columnWidthCh}ch)`
                      : viewSettings.mode === 'read'
                        ? 'min(100%, 1100px)'
                        : `min(100%, ${resolveLayout(pageSetup, { widthCm: PAPER_WIDTH_CM[pageSetup.paper], heightCm: PAPER_WIDTH_CM[pageSetup.paper] * 1.414 }).widthCm}cm)`,
                padding:
                  viewSettings.mode === 'web' || viewSettings.mode === 'draft'
                    ? '1rem'
                    : `${pageSetup.marginCm + (pageSetup.gutterPosition === 'top' ? (pageSetup.gutterCm ?? 0) : 0)}cm ${pageSetup.marginCm}cm ${pageSetup.marginCm}cm ${pageSetup.marginCm + (pageSetup.gutterPosition !== 'top' ? (pageSetup.gutterCm ?? 0) : 0)}cm`,
                fontFamily:
                  viewSettings.draftFont && viewSettings.mode === 'draft'
                    ? 'ui-monospace, monospace'
                    : pageSetup.fontFamily,
                fontSize: `${pageSetup.fontSizePt * (viewSettings.mode === 'read' ? viewSettings.readTextSize / 100 : 1)}pt`,
                zoom: zoom / 100,
                background: pageBackground,
                color: pageColour,
                backgroundImage: viewSettings.gridlines
                  ? `linear-gradient(to right, rgb(127 127 127 / 0.18) 1px, transparent 1px), linear-gradient(to bottom, rgb(127 127 127 / 0.18) 1px, transparent 1px)`
                  : undefined,
                backgroundSize: viewSettings.gridlines
                  ? `${viewSettings.grid.spacingCm}cm ${viewSettings.grid.spacingCm}cm`
                  : undefined,
                backgroundPosition: viewSettings.gridlines
                  ? `${viewSettings.grid.originXCm}cm ${viewSettings.grid.originYCm}cm`
                  : undefined,
                lineHeight: viewSettings.mode === 'immersive' ? immersive.lineHeight : undefined,
                letterSpacing:
                  viewSettings.mode === 'immersive' ? `${immersive.letterSpacingEm}em` : undefined,
                marginLeft: viewSettings.verticalRuler ? '1.5rem' : undefined,
                ...(design
                  ? {
                      ...designCssVariables(design),
                      color: pageColour ?? design.colours.text,
                      background:
                        pageBackground ??
                        (pageBackgroundCss(design.pageBackground) || design.colours.background),
                    }
                  : {}),
              } as CSSProperties
            {design && design.watermark.kind === 'text' ? (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
                    fontFamily: design.watermark.fontFamily,
                    fontSize: `${design.watermark.sizePt}pt`,
                    color: design.watermark.colour,
                    opacity: design.watermark.opacity,
                    transform:
                      design.watermark.layout === 'diagonal' ? 'rotate(-45deg)' : undefined,
                    whiteSpace: 'nowrap',
                  {design.watermark.text}
              </div>
            ) : null}
            {design && design.watermark.kind === 'picture' && design.watermark.picture ? (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
                <img
                  src={design.watermark.picture}
                  alt=""
                    width: `${design.watermark.scale * 100}%`,
                    opacity: design.watermark.opacity,
                    filter: design.watermark.washout ? 'grayscale(1) brightness(1.6)' : undefined,
                />
              </div>
            ) : null}
            {design && pageBorderCss(design.pageBorder) ? (
              <div
                aria-hidden
                className="pointer-events-none absolute"
                  inset: `${pageBorderCss(design.pageBorder)?.insetPt}pt`,
                  border: pageBorderCss(design.pageBorder)?.border,
                  outline: pageBorderCss(design.pageBorder)?.outline,
                {design.pageBorder.style === 'art' ? (
                  <span
                    className="absolute inset-x-0 -top-3 overflow-hidden text-center text-xs tracking-[0.5em]"
                    style={{ color: design.pageBorder.colour }}
                    {borderArtGlyph(design.pageBorder.art).repeat(40)}
                  </span>
              </div>
            ) : null}
                  <div className="relative">
                      style={{
                        columnCount:
                          viewSettings.mode === 'read'
                            ? viewSettings.readColumns
                            : resolveLayout(pageSetup).columns.count,
                        columnGap: `${resolveLayout(pageSetup).columns.spacingCm}cm`,
                        columnRule: resolveLayout(pageSetup).columns.lineBetween
                          ? '1px solid currentColor'
                          : undefined,
                        hyphens:
                          resolveLayout(pageSetup).hyphenation.mode === 'automatic'
                            ? 'auto'
                            : 'manual',
                      }}
                      <EditorContent editor={editor} />
