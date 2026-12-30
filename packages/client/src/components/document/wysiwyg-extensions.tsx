/** Extracted from WysiwygEditor (ratchet split); behaviour unchanged. */

import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { type Editor, Extension, Mark } from '@tiptap/react';
import type { ReactNode } from 'react';
import { findEditorMatches } from '@/components/document/DocumentFindBar';
import { insertPageBreak } from '@/components/document/DocumentInsertBar';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import type { PageSetup } from '@/lib/document';
import { characterFormatStyle } from '@/lib/document/character-format-style';
import { DEFAULT_FIND_OPTIONS } from '@/lib/document/find-replace';
import { growFontSize } from '@/lib/document/grow-font-size';
import { listFormatStyle } from '@/lib/document/list-format-style';
import { normalizeCharacterFormat } from '@/lib/document/normalize-character-format';
import { normalizeListFormat } from '@/lib/document/normalize-list-format';
import { normalizeParagraphFormat } from '@/lib/document/normalize-paragraph-format';
import { MAX_INDENT_LEVEL } from '@/lib/document/paragraph-format';
import { paragraphFormatStyle } from '@/lib/document/paragraph-format-style';
import {
  characterStyleCss,
  isUserStyleId,
  normalizeStyleId,
  paragraphStyleCss,
} from '@/lib/document/styles';

export const PAPER_WIDTH_CM: Record<PageSetup['paper'], number> = {
  a4: 21,
  'us-letter': 21.6,
  a5: 14.8,
  a3: 29.7,
};

/** Word's standard text-highlight palette (name, hex). */
export const HIGHLIGHT_COLOURS: Array<[string, string]> = [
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
export function swatchIcon(colour: string) {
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

export function DoubleStrikeIcon({ className }: { className?: string }) {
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
export const DoubleStrike = Mark.create({
  name: 'doubleStrike',
  parseHTML() {
    return [{ tag: 's[data-double-strike]' }, { tag: 'span[data-double-strike]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['s', { ...HTMLAttributes, 'data-double-strike': '' }, 0];
  },
});

/** Subscript (Word Ctrl+=): <sub>, replaces superscript. */
export const SubscriptMark = Mark.create({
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
export const SuperscriptMark = Mark.create({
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
export const TextColour = Mark.create({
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
export const CharacterStyleMark = Mark.create({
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
export const CharacterFormatMark = Mark.create({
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

export const AllCaps = capsMark('allCaps', 'data-all-caps', 'Mod-Shift-a');
export const SmallCaps = capsMark('smallCaps', 'data-small-caps', 'Mod-Shift-k');
export const HiddenText = capsMark('hiddenText', 'data-hidden-text', 'Mod-Shift-h');

/**
 * Paragraph formatting attrs (line spacing, space before/after, indent)
 * on paragraph + heading. Rendering is one inline style derived by
 * paragraphFormatStyle; data attrs carry the values through HTML.
 * Ctrl+M / Ctrl+Shift+M indent like Word.
 */
export const PARAGRAPH_FORMAT_ATTRS = [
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
export const ParagraphFormatExtension = Extension.create({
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
                  } catch (error) {
                    ignoreCaughtError(
                      'parse document tab stops attribute',
                      error,
                      'malformed tab stops read as none',
                    );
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
export const formattingMarksKey = new PluginKey<boolean>('documentFormattingMarks');
export const FormattingMarksExtension = Extension.create({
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
export const styleInstancesKey = new PluginKey<Array<{ from: number; to: number }>>(
  'documentStyleInstances',
);
export const StyleInstancesExtension = Extension.create({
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
export const ListFormatExtension = Extension.create({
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
export const FONT_COLOURS: Array<[string, string]> = [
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

export const ZOOM_MIN = 10;
export const ZOOM_MAX = 500;
export const ZOOM_STORAGE_KEY = 'dockflow-document-zoom';
export const clampZoom = (value: number) =>
  Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(value) || 100));

export function findInEditor(editor: Editor, query: string, fromSelectionEnd = true): boolean {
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
