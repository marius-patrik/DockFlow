import type { SheetFormatPatch } from '@dockflow/plugin-sheet/functions/sheet-format';
import { ACCENTS, SHEET_STYLE_FONT_SIZE } from '@dockflow/plugin-sheet/functions/sheet-styles';
import { tint } from './tint';

export function builtinStyles(): { name: string; category: string; patch: SheetFormatPatch }[] {
  const styles: { name: string; category: string; patch: SheetFormatPatch }[] = [
    { name: 'Normal', category: 'Good, Bad and Neutral', patch: { clearFormats: true } },
    {
      name: 'Good',
      category: 'Good, Bad and Neutral',
      patch: { fillColor: '#c6efce', fontColor: '#006100' },
    },
    {
      name: 'Bad',
      category: 'Good, Bad and Neutral',
      patch: { fillColor: '#ffc7ce', fontColor: '#9c0006' },
    },
    {
      name: 'Neutral',
      category: 'Good, Bad and Neutral',
      patch: { fillColor: '#ffeb9c', fontColor: '#9c6500' },
    },
    {
      name: 'Input',
      category: 'Data and Model',
      patch: {
        fillColor: '#ffcc99',
        fontColor: '#3f3f76',
        border: { preset: 'all', color: '#7f7f7f' },
      },
    },
    {
      name: 'Output',
      category: 'Data and Model',
      patch: {
        fillColor: '#f2f2f2',
        fontColor: '#3f3f3f',
        bold: true,
        border: { preset: 'all', color: '#7f7f7f' },
      },
    },
    {
      name: 'Calculation',
      category: 'Data and Model',
      patch: {
        fillColor: '#f2f2f2',
        fontColor: '#fa7d00',
        bold: true,
        border: { preset: 'all', color: '#7f7f7f' },
      },
    },
    {
      name: 'Check Cell',
      category: 'Data and Model',
      patch: {
        fillColor: '#a9d08e',
        fontColor: '#ffffff',
        bold: true,
        border: { preset: 'all', color: '#7f7f7f' },
      },
    },
    {
      name: 'Linked Cell',
      category: 'Data and Model',
      patch: {
        fontColor: '#fa7d00',
        border: { preset: 'bottom', style: 'double', color: '#fa7d00' },
      },
    },
    {
      name: 'Explanatory Text',
      category: 'Data and Model',
      patch: { fontColor: '#7f7f7f', italic: true },
    },
    {
      name: 'Note',
      category: 'Data and Model',
      patch: { fillColor: '#ffffcc', border: { preset: 'all', color: '#bfbfbf' } },
    },
    {
      name: 'Warning Text',
      category: 'Data and Model',
      patch: { fontColor: '#ff0000' },
    },
    {
      name: 'Title',
      category: 'Titles and Headings',
      patch: { fontSize: SHEET_STYLE_FONT_SIZE.title, fontColor: '#44546a' },
    },
    {
      name: 'Heading 1',
      category: 'Titles and Headings',
      patch: {
        fontSize: SHEET_STYLE_FONT_SIZE.heading1,
        bold: true,
        fontColor: '#44546a',
        border: { preset: 'bottom', color: '#44546a' },
      },
    },
    {
      name: 'Heading 2',
      category: 'Titles and Headings',
      patch: {
        fontSize: SHEET_STYLE_FONT_SIZE.heading2,
        bold: true,
        fontColor: '#44546a',
        border: { preset: 'bottom', color: '#d0d7e3' },
      },
    },
    {
      name: 'Heading 3',
      category: 'Titles and Headings',
      patch: { bold: true, fontColor: '#44546a' },
    },
    {
      name: 'Heading 4',
      category: 'Titles and Headings',
      patch: { italic: true, fontColor: '#44546a' },
    },
    {
      name: 'Total',
      category: 'Titles and Headings',
      patch: { bold: true, border: { preset: 'top', color: '#44546a' } },
    },
  ];
  ACCENTS.forEach((accent, i) => {
    styles.push({
      name: `Accent${i + 1}`,
      category: 'Themed Cell Styles',
      patch: { fillColor: accent, fontColor: '#ffffff' },
    });
    for (const pct of [20, 40, 60]) {
      styles.push({
        name: `Accent${i + 1} ${pct}%`,
        category: 'Themed Cell Styles',
        patch: { fillColor: tint(accent, 1 - pct / 100), fontColor: '#000000' },
      });
    }
  });
  styles.push(
    { name: 'Currency', category: 'Number Format', patch: { numberFormat: 'accounting' } },
    {
      name: 'Currency [0]',
      category: 'Number Format',
      patch: { numberFormat: '_("$"* #,##0_);_("$"* (#,##0);_("$"* "-"??_);_(@_)' },
    },
    { name: 'Comma', category: 'Number Format', patch: { numberFormat: 'comma' } },
    { name: 'Comma [0]', category: 'Number Format', patch: { numberFormat: '#,##0' } },
    { name: 'Percent', category: 'Number Format', patch: { numberFormat: 'percent0' } },
    {
      name: 'Hyperlink',
      category: 'Number Format',
      patch: { fontColor: '#0563c1', underline: 'single' },
    },
    {
      name: 'Followed Hyperlink',
      category: 'Number Format',
      patch: { fontColor: '#954f72', underline: 'single' },
    },
  );
  return styles;
}
