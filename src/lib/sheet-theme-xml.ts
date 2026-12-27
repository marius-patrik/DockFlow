import { officeTheme, type SheetTheme, type SheetThemeColorSlot } from './sheet-model';
import { normalizeThemeHex, THEME_COLOR_SLOTS } from './sheet-themes';

/**
 * Office theme part (`a:theme`) build/parse (slice 17), shared by
 * xlsx export/import and `.thmx` theme files. Pure string work so
 * both server paths and unit tests use it directly.
 */

const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unescapeXml = (text: string) =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

function colorElement(slot: SheetThemeColorSlot, hex: string): string {
  const value = hex.replace('#', '').toUpperCase();
  // Excel writes pure black/white dk1/lt1 as system colours.
  if (slot === 'dk1' && value === '000000')
    return `<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>`;
  if (slot === 'lt1' && value === 'FFFFFF')
    return `<a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>`;
  return `<a:${slot}><a:srgbClr val="${value}"/></a:${slot}>`;
}

const EFFECT_STYLES: Record<SheetTheme['effects'], string> = {
  office:
    '<a:effectStyle><a:effectLst/></a:effectStyle>' +
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="38100" dist="19050" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="40000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle>' +
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="57150" dist="19050" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="35000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle>',
  subtle:
    '<a:effectStyle><a:effectLst/></a:effectStyle>' +
    '<a:effectStyle><a:effectLst/></a:effectStyle>' +
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="19050" dist="9525" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="25000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle>',
  moderate:
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="38100" dist="19050" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="40000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle>' +
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="57150" dist="28575" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="40000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle>' +
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="76200" dist="38100" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="45000"/></a:srgbClr></a:outerShdw><a:reflection blurRad="6350" stA="50000" endA="300" endPos="90000" dir="5400000" sy="-100000" algn="bl" rotWithShape="0"/></a:effectLst></a:effectStyle>',
  intense:
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="57150" dist="28575" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="50000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle>' +
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="76200" dist="38100" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="55000"/></a:srgbClr></a:outerShdw><a:reflection blurRad="6350" stA="60000" endA="300" endPos="90000" dir="5400000" sy="-100000" algn="bl" rotWithShape="0"/></a:effectLst></a:effectStyle>' +
    '<a:effectStyle><a:effectLst><a:outerShdw blurRad="95250" dist="57150" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="60000"/></a:srgbClr></a:outerShdw><a:reflection blurRad="6350" stA="70000" endA="300" endPos="90000" dir="5400000" sy="-100000" algn="bl" rotWithShape="0"/></a:effectLst></a:effectStyle>',
};

export function themeToXml(theme: SheetTheme): string {
  const colors = THEME_COLOR_SLOTS.map((slot) => colorElement(slot, theme.colors[slot])).join('');
  const fill = (slot: string) =>
    `<a:solidFill><a:schemeClr val="${slot}"/></a:solidFill>`;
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

/** Junk-tolerant parse: missing slots/fonts fall back to Office. */
export function themeFromXml(xml: string): SheetTheme {
  const fallback = officeTheme();
  const name =
    unescapeXml(xml.match(/<a:theme[^>]*\bname="([^"]*)"/)?.[1] ?? '').trim() || fallback.name;
  const colors = { ...fallback.colors };
  for (const slot of THEME_COLOR_SLOTS) {
    const section = xml.match(new RegExp(`<a:${slot}>([\\s\\S]*?)</a:${slot}>`))?.[1];
    if (!section) continue;
    const srgb = section.match(/<a:srgbClr[^>]*\bval="([0-9a-fA-F]{6})"/)?.[1];
    const sys = section.match(/<a:sysClr[^>]*\blastClr="([0-9a-fA-F]{6})"/)?.[1];
    const parsed = normalizeThemeHex(`#${srgb ?? sys ?? ''}`);
    if (parsed) colors[slot] = parsed;
  }
  const font = (kind: 'majorFont' | 'minorFont', fallbackFont: string) => {
    const section = xml.match(new RegExp(`<a:${kind}>([\\s\\S]*?)</a:${kind}>`))?.[1];
    const typeface = section?.match(/<a:latin[^>]*\btypeface="([^"]*)"/)?.[1];
    return unescapeXml(typeface ?? '').trim() || fallbackFont;
  };
  const effectsName = xml.match(/<a:fmtScheme[^>]*\bname="([^"]*)"/)?.[1]?.toLowerCase();
  const effects: SheetTheme['effects'] =
    effectsName === 'subtle' || effectsName === 'moderate' || effectsName === 'intense'
      ? effectsName
      : 'office';
  return {
    name: name.slice(0, 255),
    colors,
    majorFont: font('majorFont', fallback.majorFont).slice(0, 128),
    minorFont: font('minorFont', fallback.minorFont).slice(0, 128),
    effects,
  };
}
