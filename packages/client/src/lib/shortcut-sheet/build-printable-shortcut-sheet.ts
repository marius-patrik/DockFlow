import type { ShortcutGroup } from './group-shortcuts';

/** Printable sheet type sizes (px): standalone print document, sized
 * for paper rather than the UI type scale. */
const PRINTABLE_SHEET_TITLE_FONT_SIZE_PX = 18;
const PRINTABLE_SHEET_SECTION_FONT_SIZE_PX = 12;
const PRINTABLE_SHEET_NOTE_FONT_SIZE_PX = 12;

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/**
 * Standalone printable cheat sheet (UX §15): one self-contained HTML
 * document from the live grouped bindings — no app CSS, no scripts —
 * so the browser print dialog (or save-as-PDF) produces a clean
 * two-column sheet. Labels are escaped; bindings render as typed.
 */
export function buildPrintableShortcutSheet(groups: ShortcutGroup[], title: string): string {
  const sections = groups
    .map((group) => {
      const rows = group.entries
        .map(
          (entry) =>
            `<tr><td>${escapeHtml(entry.label)}${entry.overridden ? ' *' : ''}</td>` +
            `<td class="keys">${escapeHtml(entry.bindingLabel || entry.binding)}</td></tr>`,
        )
        .join('');
      return `<section><h2>${escapeHtml(group.category)}</h2><table>${rows}</table></section>`;
    })
    .join('');
  return [
    '<!doctype html><html><head><meta charset="utf-8">',
    `<title>${escapeHtml(title)}</title>`,
    '<style>body{font:13px/1.45 system-ui,sans-serif;margin:24px;color:#111}',
    `h1{font-size:${PRINTABLE_SHEET_TITLE_FONT_SIZE_PX}px;margin:0 0 4px}` +
      `h2{font-size:${PRINTABLE_SHEET_SECTION_FONT_SIZE_PX}px;text-transform:uppercase;`,
    'letter-spacing:.06em;color:#555;margin:16px 0 4px}main{columns:2;column-gap:32px}',
    'section{break-inside:avoid}table{border-collapse:collapse;width:100%}',
    'td{padding:2px 0;vertical-align:top}.keys{text-align:right;white-space:nowrap;',
    'font-family:ui-monospace,monospace;padding-left:16px}',
    `.note{color:#555;font-size:${PRINTABLE_SHEET_NOTE_FONT_SIZE_PX}px}</style></head><body>`,
    `<h1>${escapeHtml(title)}</h1>`,
    '<p class="note">* changed from the default binding</p>',
    `<main>${sections}</main></body></html>`,
  ].join('');
}
