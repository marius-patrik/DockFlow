import type { DocumentDesign } from '@dockflow/lib/document-types';
import { THEME_COLOUR_SLOTS } from './design-storage';
import { escapeXml } from './escape-xml';

export function themeToThmxXml(design: DocumentDesign): string {
  const clr = THEME_COLOUR_SLOTS.map(
    ([key, slot]) =>
      `<a:${slot}><a:srgbClr val="${design.colours[key].slice(1).toUpperCase()}"/></a:${slot}>`,
  ).join('');
  // dk2/lt2 mirror text/background so Word readers get a full scheme.
  const extra = `<a:dk2><a:srgbClr val="${design.colours.text.slice(1).toUpperCase()}"/></a:dk2><a:lt2><a:srgbClr val="${design.colours.background.slice(1).toUpperCase()}"/></a:lt2>`;
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${escapeXml(design.themeName)}">`,
    '<a:themeElements>',
    `<a:clrScheme name="${escapeXml(design.themeName)}">${clr}${extra}</a:clrScheme>`,
    `<a:fontScheme name="${escapeXml(design.themeName)}">`,
    `<a:majorFont><a:latin typeface="${escapeXml(design.fonts.heading)}"/></a:majorFont>`,
    `<a:minorFont><a:latin typeface="${escapeXml(design.fonts.body)}"/></a:minorFont>`,
    '</a:fontScheme>',
    `<a:fmtScheme name="${design.effects}"><a:fillStyleLst/><a:lnStyleLst/><a:effectStyleLst/><a:bgFillStyleLst/></a:fmtScheme>`,
    '</a:themeElements></a:theme>',
  ].join('');
}
