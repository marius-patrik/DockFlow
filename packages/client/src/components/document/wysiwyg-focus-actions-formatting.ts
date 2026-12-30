import { toolbarAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import { UnderlineIcon } from 'lucide-animated';
import {
  Baseline,
  CaseSensitive,
  Highlighter,
  Strikethrough,
  Subscript,
  Superscript,
} from 'lucide-react';
import { toolbarAnimatedIcon } from '@/components/pdf/toolbar-animated-icon';
import type { ChangeCaseMode } from '@/lib/document/change-case';
import {
  ENCLOSE_SHAPES,
  type EncloseShape,
  FIT_TEXT_WIDTHS_CM,
  LIGATURE_MODES,
  type LigatureMode,
  RUBY_ALIGNS,
  RUN_LANGUAGES,
  type RubyAlign,
  TEXT_EFFECTS,
  type TextEffect,
  UNDERLINE_STYLES,
  type UnderlineStyle,
} from '@/lib/document/character-format';
import { isEmptyCharacterFormat } from '@/lib/document/is-empty-character-format';
import { normalizeCharacterFormat } from '@/lib/document/normalize-character-format';
import type { ToolbarAction } from '@/lib/toolbar';
import {
  DoubleStrikeIcon,
  FONT_COLOURS,
  HIGHLIGHT_COLOURS,
  swatchIcon,
} from './wysiwyg-extensions';

interface BuildWysiwygFocusActionsFormattingOptions {
  t: import('i18next').TFunction<'translation', undefined>;
  editor: Editor;
  setToolBar: import('react').Dispatch<
    import('react').SetStateAction<
      'highlight' | 'colour' | 'table' | 'zoom' | 'font' | 'character-layout' | 'picture' | null
    >
  >;
  setCustomHighlight: import('react').Dispatch<import('react').SetStateAction<string>>;
  setRubyDraft: import('react').Dispatch<import('react').SetStateAction<string>>;
  setFitDraft: import('react').Dispatch<import('react').SetStateAction<string>>;
  applyChangeCase: (mode: ChangeCaseMode) => void;
  chain: () => ReturnType<ReturnType<Editor['chain']>['focus']>;
}

export function buildWysiwygFocusActionsFormatting({
  t,
  editor,
  setToolBar,
  setCustomHighlight,
  setRubyDraft,
  setFitDraft,
  applyChangeCase,
  chain,
}: BuildWysiwygFocusActionsFormattingOptions): ToolbarAction[] {
  return [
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
            separatorBefore: colour === FONT_COLOURS[0]?.[1],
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
            separatorBefore: colour === FONT_COLOURS[0]?.[1],
            checked: format.effectColor === colour,
            onSelect: () =>
              apply({ textEffect: format.textEffect ?? 'shadow', effectColor: colour }),
          })),
          ...FONT_COLOURS.map(([name, colour]) => ({
            id: `document.character-advanced.shading.${colour}`,
            label: `${t('document.characterShading', 'Character shading')}: ${name}`,
            icon: swatchIcon(colour),
            separatorBefore: colour === FONT_COLOURS[0]?.[1],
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
            separatorBefore: colour === FONT_COLOURS[0]?.[1],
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
          format.enclose || format.rubyText || format.fitTextWidthCm || format.eastAsianLayout,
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
  ];
}
