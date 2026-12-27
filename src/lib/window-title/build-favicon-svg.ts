function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/**
 * Inline SVG favicon: accent rounded square with the app initial, plus a
 * contrasting corner dot while any file is dirty. Colours come from the
 * live theme vars, so profiles recolour it with the rest of the chrome.
 */
export function buildFaviconSvg(dirty: boolean, background: string, foreground: string): string {
  const bg = escapeXml(background.trim() || '#181818');
  const fg = escapeXml(foreground.trim() || '#fafafa');
  const dot = dirty
    ? `<circle cx="50" cy="14" r="9" fill="${fg}" stroke="${bg}" stroke-width="3"/>`
    : '';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<rect width="64" height="64" rx="14" fill="${bg}"/>` +
    `<text x="32" y="44" font-family="system-ui,sans-serif" font-size="36" font-weight="600" fill="${fg}" text-anchor="middle">D</text>` +
    `${dot}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
