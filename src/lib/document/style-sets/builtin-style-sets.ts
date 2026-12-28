import { DOCUMENT_STYLES, type DocumentStyle } from '../styles';
import type { DocumentStyleSet, StyleDocDefaults } from './style-set-types';

/**
 * Word's built-in style sets (Design > Style Set gallery) as data:
 * each set restyles Normal (docDefaults), Title/Subtitle, headings,
 * Quote/Intense Quote, Caption and the accent character styles
 * coherently. Overrides are full definitions derived from the
 * built-ins, so applying a set is a plain catalogue replacement.
 */

interface SetPatch {
  font?: string;
  size?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  allCaps?: boolean;
  smallCaps?: boolean;
  align?: DocumentStyle['textAlign'];
  before?: number;
  after?: number;
  spacing?: number;
}

const BY_ID = new Map(DOCUMENT_STYLES.map((style) => [style.id, style]));

function override(id: string, patch: SetPatch): DocumentStyle {
  const base = BY_ID.get(id);
  if (!base) throw new Error(`Unknown style in style set: ${id}`);
  return {
    ...base,
    custom: true,
    textAlign: patch.align ?? base.textAlign,
    paragraph: {
      ...base.paragraph,
      ...(patch.before !== undefined ? { spaceBeforePt: patch.before } : {}),
      ...(patch.after !== undefined ? { spaceAfterPt: patch.after } : {}),
      ...(patch.spacing !== undefined
        ? { lineSpacingMode: 'multiple' as const, lineSpacingMultiple: patch.spacing }
        : {}),
    },
    character: {
      ...base.character,
      ...(patch.bold !== undefined ? { bold: patch.bold } : {}),
      ...(patch.italic !== undefined ? { italic: patch.italic } : {}),
      ...(patch.allCaps !== undefined ? { allCaps: patch.allCaps } : {}),
      ...(patch.smallCaps !== undefined ? { smallCaps: patch.smallCaps } : {}),
      ...(patch.color !== undefined ? { color: patch.color } : {}),
      format: {
        ...base.character.format,
        ...(patch.font !== undefined ? { fontFamily: patch.font } : {}),
        ...(patch.size !== undefined ? { fontSizePt: patch.size } : {}),
      },
    },
  };
}

function styleSet(
  id: string,
  name: string,
  description: string,
  docDefaults: StyleDocDefaults,
  patches: Record<string, SetPatch>,
): DocumentStyleSet {
  return {
    id,
    name,
    description,
    docDefaults,
    overrides: Object.entries(patches).map(([styleId, patch]) => override(styleId, patch)),
    custom: false,
  };
}

const SERIF = 'Liberation Serif';
const SANS = 'Liberation Sans';
const MONO = 'Liberation Mono';

export const BUILTIN_STYLE_SETS: DocumentStyleSet[] = [
  styleSet(
    'default',
    'Default',
    'Word default template styles.',
    { fontFamily: null, fontSizePt: 11, lineSpacingMultiple: 1.08, spaceAfterPt: 8, color: null },
    {},
  ),
  styleSet(
    'distinctive',
    'Distinctive',
    'Sans headings in deep teal, generous spacing.',
    {
      fontFamily: SANS,
      fontSizePt: 11,
      lineSpacingMultiple: 1.15,
      spaceAfterPt: 8,
      color: '#262626',
    },
    {
      normal: { font: SANS, size: 11, spacing: 1.15, after: 8, color: '#262626' },
      title: { font: SANS, size: 30, color: '#0f4c5c', bold: true },
      subtitle: { font: SANS, size: 15, color: '#5a7d8a' },
      'heading-1': {
        font: SANS,
        size: 17,
        color: '#0f4c5c',
        bold: true,
        allCaps: true,
        before: 18,
      },
      'heading-2': { font: SANS, size: 14, color: '#17708a', bold: true, before: 14 },
      'heading-3': { font: SANS, size: 12, color: '#17708a', bold: true },
      quote: { font: SERIF, size: 14, color: '#0f4c5c' },
      'intense-quote': { font: SERIF, size: 12, color: '#0f4c5c' },
      caption: { font: SANS, size: 9, color: '#5a7d8a' },
      'intense-emphasis': { color: '#0f4c5c' },
      hyperlink: { color: '#17708a' },
    },
  ),
  styleSet(
    'elegant',
    'Elegant',
    'Serif body, small-cap headings, muted greys.',
    {
      fontFamily: SERIF,
      fontSizePt: 11,
      lineSpacingMultiple: 1.15,
      spaceAfterPt: 6,
      color: '#333333',
    },
    {
      normal: { font: SERIF, size: 11, spacing: 1.15, after: 6, color: '#333333' },
      title: { font: SERIF, size: 28, color: '#262626', smallCaps: true },
      subtitle: { font: SERIF, size: 14, color: '#808080', italic: true },
      'heading-1': { font: SERIF, size: 16, color: '#404040', smallCaps: true, before: 16 },
      'heading-2': { font: SERIF, size: 13, color: '#595959', smallCaps: true, before: 12 },
      'heading-3': { font: SERIF, size: 12, color: '#595959', italic: true },
      quote: { font: SERIF, size: 13, color: '#595959' },
      'intense-quote': { font: SERIF, size: 12, color: '#404040' },
      caption: { font: SERIF, size: 9, color: '#808080' },
      'intense-emphasis': { color: '#404040' },
      hyperlink: { color: '#595959' },
    },
  ),
  styleSet(
    'fancy',
    'Fancy',
    'Display serif title, plum accent.',
    {
      fontFamily: SERIF,
      fontSizePt: 11,
      lineSpacingMultiple: 1.12,
      spaceAfterPt: 8,
      color: '#2b2135',
    },
    {
      normal: { font: SERIF, size: 11, spacing: 1.12, after: 8, color: '#2b2135' },
      title: { font: SERIF, size: 32, color: '#5b2a86', italic: true },
      subtitle: { font: SANS, size: 14, color: '#8e6bb5' },
      'heading-1': { font: SERIF, size: 18, color: '#5b2a86', italic: true, before: 16 },
      'heading-2': { font: SANS, size: 13, color: '#7a3fa3', bold: true, before: 12 },
      'heading-3': { font: SANS, size: 11, color: '#7a3fa3', bold: true, italic: true },
      quote: { font: SERIF, size: 15, color: '#5b2a86' },
      'intense-quote': { font: SERIF, size: 12, color: '#5b2a86' },
      caption: { font: SANS, size: 9, color: '#8e6bb5' },
      'intense-emphasis': { color: '#5b2a86' },
      hyperlink: { color: '#7a3fa3' },
    },
  ),
  styleSet(
    'manuscript',
    'Manuscript',
    'Double-spaced serif, centred cap headings.',
    {
      fontFamily: SERIF,
      fontSizePt: 12,
      lineSpacingMultiple: 2,
      spaceAfterPt: 0,
      color: '#000000',
    },
    {
      normal: { font: SERIF, size: 12, spacing: 2, after: 0, color: '#000000' },
      title: { font: SERIF, size: 16, color: '#000000', align: 'center', allCaps: true },
      subtitle: { font: SERIF, size: 12, color: '#000000', align: 'center' },
      'heading-1': {
        font: SERIF,
        size: 12,
        color: '#000000',
        align: 'center',
        allCaps: true,
        before: 24,
      },
      'heading-2': { font: SERIF, size: 12, color: '#000000', bold: true, before: 12 },
      'heading-3': { font: SERIF, size: 12, color: '#000000', italic: true },
      quote: { font: SERIF, size: 12, color: '#000000', align: 'left' },
      'intense-quote': { font: SERIF, size: 12, color: '#000000' },
      caption: { font: SERIF, size: 10, color: '#262626' },
      'intense-emphasis': { color: '#000000', bold: true },
      hyperlink: { color: '#000000' },
    },
  ),
  styleSet(
    'newsprint',
    'Newsprint',
    'Justified serif columns, black bold headlines.',
    {
      fontFamily: SERIF,
      fontSizePt: 10,
      lineSpacingMultiple: 1.05,
      spaceAfterPt: 4,
      color: '#1a1a1a',
    },
    {
      normal: {
        font: SERIF,
        size: 10,
        spacing: 1.05,
        after: 4,
        color: '#1a1a1a',
        align: 'justify',
      },
      title: { font: SERIF, size: 26, color: '#000000', bold: true, align: 'center' },
      subtitle: { font: SERIF, size: 13, color: '#404040', italic: true, align: 'center' },
      'heading-1': { font: SERIF, size: 15, color: '#000000', bold: true, before: 12 },
      'heading-2': { font: SERIF, size: 12, color: '#000000', bold: true, before: 10 },
      'heading-3': { font: SERIF, size: 10, color: '#262626', bold: true, italic: true },
      quote: { font: SERIF, size: 12, color: '#262626' },
      'intense-quote': { font: SERIF, size: 11, color: '#000000' },
      caption: { font: SANS, size: 8, color: '#595959' },
      'intense-emphasis': { color: '#000000', bold: true },
      hyperlink: { color: '#262626' },
    },
  ),
  styleSet(
    'perspective',
    'Perspective',
    'Sans with a burnt-orange accent and airy headings.',
    {
      fontFamily: SANS,
      fontSizePt: 11,
      lineSpacingMultiple: 1.2,
      spaceAfterPt: 10,
      color: '#33302e',
    },
    {
      normal: { font: SANS, size: 11, spacing: 1.2, after: 10, color: '#33302e' },
      title: { font: SANS, size: 30, color: '#b84a12' },
      subtitle: { font: SANS, size: 15, color: '#8a7f76' },
      'heading-1': { font: SANS, size: 18, color: '#b84a12', before: 20 },
      'heading-2': { font: SANS, size: 14, color: '#d95d1e', before: 16 },
      'heading-3': { font: SANS, size: 12, color: '#d95d1e', bold: true },
      quote: { font: SERIF, size: 14, color: '#b84a12' },
      'intense-quote': { font: SERIF, size: 12, color: '#b84a12' },
      caption: { font: SANS, size: 9, color: '#8a7f76' },
      'intense-emphasis': { color: '#b84a12' },
      hyperlink: { color: '#d95d1e' },
    },
  ),
  styleSet(
    'simple',
    'Simple',
    'Plain black sans, no accent colour.',
    {
      fontFamily: SANS,
      fontSizePt: 11,
      lineSpacingMultiple: 1.15,
      spaceAfterPt: 6,
      color: '#000000',
    },
    {
      normal: { font: SANS, size: 11, spacing: 1.15, after: 6, color: '#000000' },
      title: { font: SANS, size: 24, color: '#000000', bold: true },
      subtitle: { font: SANS, size: 14, color: '#595959' },
      'heading-1': { font: SANS, size: 16, color: '#000000', bold: true, before: 14 },
      'heading-2': { font: SANS, size: 13, color: '#262626', bold: true, before: 12 },
      'heading-3': { font: SANS, size: 11, color: '#404040', bold: true },
      quote: { font: SANS, size: 12, color: '#404040' },
      'intense-quote': { font: SANS, size: 11, color: '#262626' },
      caption: { font: SANS, size: 9, color: '#595959' },
      'intense-emphasis': { color: '#000000', bold: true },
      hyperlink: { color: '#262626' },
    },
  ),
  styleSet(
    'traditional',
    'Traditional',
    'Centred serif title, small-cap brown headings.',
    {
      fontFamily: SERIF,
      fontSizePt: 12,
      lineSpacingMultiple: 1.15,
      spaceAfterPt: 6,
      color: '#26221e',
    },
    {
      normal: { font: SERIF, size: 12, spacing: 1.15, after: 6, color: '#26221e' },
      title: { font: SERIF, size: 26, color: '#4a2f23', align: 'center', smallCaps: true },
      subtitle: { font: SERIF, size: 14, color: '#7a5c4a', align: 'center', italic: true },
      'heading-1': { font: SERIF, size: 15, color: '#4a2f23', smallCaps: true, before: 16 },
      'heading-2': { font: SERIF, size: 13, color: '#6b4530', smallCaps: true, before: 12 },
      'heading-3': { font: SERIF, size: 12, color: '#6b4530', italic: true },
      quote: { font: SERIF, size: 13, color: '#4a2f23' },
      'intense-quote': { font: SERIF, size: 12, color: '#4a2f23' },
      caption: { font: SERIF, size: 9, color: '#7a5c4a' },
      'intense-emphasis': { color: '#4a2f23' },
      hyperlink: { color: '#6b4530' },
    },
  ),
  styleSet(
    'word-2003',
    'Word 2003',
    'Serif 12pt body, bold sans headings, single spacing.',
    {
      fontFamily: SERIF,
      fontSizePt: 12,
      lineSpacingMultiple: 1,
      spaceAfterPt: 0,
      color: '#000000',
    },
    {
      normal: { font: SERIF, size: 12, spacing: 1, after: 0, color: '#000000' },
      title: { font: SANS, size: 26, color: '#000000', bold: true },
      subtitle: { font: SANS, size: 14, color: '#404040' },
      'heading-1': { font: SANS, size: 16, color: '#000000', bold: true, before: 24, after: 0 },
      'heading-2': { font: SANS, size: 14, color: '#000000', bold: true, italic: true, before: 18 },
      'heading-3': { font: SANS, size: 13, color: '#000000', bold: true, before: 12 },
      quote: { font: SERIF, size: 12, color: '#262626', align: 'left' },
      'intense-quote': { font: SERIF, size: 12, color: '#000000' },
      caption: { font: SANS, size: 10, color: '#404040', bold: true },
      'intense-emphasis': { color: '#000000', bold: true },
      hyperlink: { color: '#0000ff' },
    },
  ),
  styleSet(
    'word-2010',
    'Word 2010',
    'Sans body, serif blue headings.',
    {
      fontFamily: SANS,
      fontSizePt: 11,
      lineSpacingMultiple: 1.15,
      spaceAfterPt: 10,
      color: '#262626',
    },
    {
      normal: { font: SANS, size: 11, spacing: 1.15, after: 10, color: '#262626' },
      title: { font: SERIF, size: 26, color: '#17365d' },
      subtitle: { font: SANS, size: 14, color: '#4f81bd' },
      'heading-1': { font: SERIF, size: 14, color: '#365f91', bold: true, before: 24, after: 0 },
      'heading-2': { font: SERIF, size: 13, color: '#4f81bd', bold: true, before: 10 },
      'heading-3': { font: SERIF, size: 11, color: '#4f81bd', bold: true, before: 10 },
      quote: { font: SERIF, size: 13, color: '#365f91' },
      'intense-quote': { font: SERIF, size: 12, color: '#365f91' },
      caption: { font: SANS, size: 9, color: '#4f81bd', bold: true },
      'intense-emphasis': { color: '#365f91' },
      hyperlink: { color: '#0563c1' },
    },
  ),
  styleSet(
    'word-2013',
    'Word 2013',
    'Light sans headings in Word blue.',
    {
      fontFamily: SANS,
      fontSizePt: 11,
      lineSpacingMultiple: 1.08,
      spaceAfterPt: 8,
      color: '#262626',
    },
    {
      normal: { font: SANS, size: 11, spacing: 1.08, after: 8, color: '#262626' },
      title: { font: SANS, size: 28, color: '#000000' },
      subtitle: { font: SANS, size: 16, color: '#595959' },
      'heading-1': { font: SANS, size: 16, color: '#2e74b5', before: 12, after: 2 },
      'heading-2': { font: SANS, size: 13, color: '#2e74b5', before: 2, after: 2 },
      'heading-3': { font: SANS, size: 12, color: '#1f4d78', before: 2, after: 2 },
      quote: { font: SANS, size: 14, color: '#404040' },
      'intense-quote': { font: SANS, size: 12, color: '#2e74b5' },
      caption: { font: SANS, size: 9, color: '#595959' },
      'intense-emphasis': { color: '#2e74b5' },
      hyperlink: { color: '#0563c1' },
      'html-code': { font: MONO, size: 10 },
    },
  ),
];
