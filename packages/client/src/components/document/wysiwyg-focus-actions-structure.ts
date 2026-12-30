/** Extracted from WysiwygEditor (ratchet split); behaviour unchanged. */

import { toolbarAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  LinkIcon,
  ListIcon,
} from 'lucide-animated';
import {
  AlignJustify,
  ArrowDownAZ,
  Code,
  Eraser,
  FilePlus2,
  ImagePlus,
  ListChecks,
  ListIndentDecrease,
  ListIndentIncrease,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Table as TableIcon,
} from 'lucide-react';
import type { LayoutTab } from '@/components/document/DocumentLayoutBar';
import type { DocumentLinksTab } from '@/components/document/DocumentLinksBar';
import { toolbarAnimatedIcon } from '@/components/pdf/toolbar-animated-icon';
import { levelMarker } from '@/lib/document/level-marker';
import { BULLET_STYLES, BULLET_SYMBOLS, NUMBER_FORMATS } from '@/lib/document/list-format';
import { MULTILEVEL_GALLERY } from '@/lib/document/lists';
import { normalizeListFormat } from '@/lib/document/normalize-list-format';
import { normalizeParagraphFormat } from '@/lib/document/normalize-paragraph-format';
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
  OUTLINE_LEVELS,
  type ParagraphFormat,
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
} from '@/lib/document/sort-paragraphs';
import type { ToolbarAction } from '@/lib/toolbar';
import { FONT_COLOURS } from './wysiwyg-extensions';

interface BuildWysiwygFocusActionsStructureOptions {
  t: import('i18next').TFunction<'translation', undefined>;
  editor: Editor;
  reviewTab: 'comments' | 'tracking' | 'thesaurus' | 'word-count' | null;
  setReviewTab: import('react').Dispatch<
    import('react').SetStateAction<'comments' | 'tracking' | 'thesaurus' | 'word-count' | null>
  >;
  accessibilityOpen: boolean;
  setAccessibilityOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  printOpen: boolean;
  setPrintOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  backstageOpen: boolean;
  setBackstageOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  linksTab: DocumentLinksTab | null;
  setLinksTab: import('react').Dispatch<import('react').SetStateAction<DocumentLinksTab | null>>;
  layoutTab: LayoutTab | null;
  setLayoutTab: import('react').Dispatch<import('react').SetStateAction<LayoutTab | null>>;
  showMarks: boolean;
  sortHeaderRow: boolean;
  setSortHeaderRow: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  toolBar:
    | 'highlight'
    | 'colour'
    | 'table'
    | 'zoom'
    | 'font'
    | 'character-layout'
    | 'picture'
    | null;
  setToolBar: import('react').Dispatch<
    import('react').SetStateAction<
      'highlight' | 'colour' | 'table' | 'zoom' | 'font' | 'character-layout' | 'picture' | null
    >
  >;
  toggleShowMarks: () => void;
  sortBlocks: (type: SortKeyType, direction: SortDirection) => void;
  chain: () => ReturnType<ReturnType<Editor['chain']>['focus']>;
}

export function buildWysiwygFocusActionsStructure({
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
}: BuildWysiwygFocusActionsStructureOptions): ToolbarAction[] {
  return [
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
            onSelect: () => applyNumber({ multilevel: !numberFormat.multilevel, listStyle: null }),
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
        chain().setTextAlign(value).updateAttributes(blockType, { distributedAlign: null }).run();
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
      const format: ParagraphFormat = normalizeParagraphFormat(editor.getAttributes(blockType));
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
            onSelect: () => setFormat({ indentLevel: Math.min(MAX_INDENT_LEVEL, indent + 1) }),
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
              format.lineSpacingMode === 'multiple' && format.lineSpacingMultiple === multiple,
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
            onSelect: () => setFormat({ widowControl: format.widowControl === false }),
          },
          {
            id: 'document.page-break-before',
            label: t('document.pageBreakBefore', 'Page break before'),
            checked: format.pageBreakBefore === true,
            onSelect: () => setFormat({ pageBreakBefore: format.pageBreakBefore ? null : true }),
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
            onSelect: () => setFormat({ allowLatinWrap: format.allowLatinWrap ? null : true }),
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
              format.tabStops?.length && format.tabStops.every((stop) => stop.leader === leader),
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
      id: 'document.backstage',
      label: t('document.backstage', 'File'),
      icon: FilePlus2,
      checked: backstageOpen,
      onSelect: () => setBackstageOpen((open) => !open),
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
  ];
}
