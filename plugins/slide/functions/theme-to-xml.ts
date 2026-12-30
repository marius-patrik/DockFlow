import type { SheetTheme, SheetThemeColorSlot } from '@dockflow/plugin-sheet/functions/sheet-model';
import { EFFECT_STYLES } from '@dockflow/plugin-sheet/functions/sheet-theme-xml';
import { THEME_COLOR_SLOTS } from '@dockflow/plugin-sheet/functions/sheet-themes';

const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function colorElement(slot: SheetThemeColorSlot, hex: string): string {
  const value = hex.replace('#', '').toUpperCase();
  // Excel writes pure black/white dk1/lt1 as system colours.
  if (slot === 'dk1' && value === '000000')
    return `<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>`;
  if (slot === 'lt1' && value === 'FFFFFF')
    return `<a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>`;
  return `<a:${slot}><a:srgbClr val="${value}"/></a:${slot}>`;
}

export function themeToXml(theme: SheetTheme): string {
  const colors = THEME_COLOR_SLOTS.map((slot) => colorElement(slot, theme.colors[slot])).join('');
  const fill = (slot: string) => `<a:solidFill><a:schemeClr val="${slot}"/></a:solidFill>`;
  const line = (width: number, slot: string) =>
    `<a:ln w="${width}" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="${slot}"/></a:solidFill><a:prstDash val="solid"/></a:ln>`;
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n` +
    `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${escapeXml(theme.name)}">` +
    `<a:themeElements>` +
    `<a:clrScheme name="${escapeXml(theme.name)}">${colors}</a:clrScheme>` +
    `<a:fontScheme name="${escapeXml(theme.name)}">` +
    `<a:majorFont><a:latin typeface="${escapeXml(theme.majorFont)}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>` +
    `<a:minorFont><a:latin typeface="${escapeXml(theme.minorFont)}"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>` +
    `</a:fontScheme>` +
    `<a:fmtScheme name="${escapeXml(theme.effects)}">` +
    `<a:fillStyleLst>${fill('phClr')}${fill('accent1')}${fill('accent2')}</a:fillStyleLst>` +
    `<a:lnStyleLst>${line(6350, 'phClr')}${line(12700, 'phClr')}${line(19050, 'phClr')}</a:lnStyleLst>` +
    `<a:effectStyleLst>${EFFECT_STYLES[theme.effects]}</a:effectStyleLst>` +
    `<a:bgFillStyleLst>${fill('phClr')}${fill('lt2')}${fill('dk2')}</a:bgFillStyleLst>` +
    `</a:fmtScheme></a:themeElements></a:theme>`
  );
}
