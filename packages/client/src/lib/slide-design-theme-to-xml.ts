import { THEME_COLOR_SLOTS } from '@dockflow/plugin-slide/functions/slide-design';
import type { SlideTheme } from '@dockflow/plugin-slide/functions/slide-model';
import { themeColors } from './theme-colors';

function xmlEscape(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** DrawingML theme XML for save-current-theme (.thmx theme part). */
export function themeToXml(theme: SlideTheme): string {
  const colors = themeColors(theme);
  const scheme = THEME_COLOR_SLOTS.map(
    (slot, i) =>
      `    <a:${slot}><a:srgbClr val="${(colors[i] ?? '').replace('#', '').toUpperCase()}"/></a:${slot}>`,
  ).join('\n');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${xmlEscape(theme.name)}">
  <a:themeElements>
    <a:clrScheme name="${xmlEscape(theme.name)}">
${scheme}
    </a:clrScheme>
    <a:fontScheme name="${xmlEscape(theme.name)}">
      <a:majorFont><a:latin typeface="${xmlEscape(theme.headingFont)}"/><a:ea typeface="${xmlEscape(theme.headingFontEa)}"/><a:cs typeface="${xmlEscape(theme.headingFontCs)}"/></a:majorFont>
      <a:minorFont><a:latin typeface="${xmlEscape(theme.bodyFont)}"/><a:ea typeface="${xmlEscape(theme.bodyFontEa)}"/><a:cs typeface="${xmlEscape(theme.bodyFontCs)}"/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="${xmlEscape(theme.name)}"/>
  </a:themeElements>
</a:theme>
`;
}
