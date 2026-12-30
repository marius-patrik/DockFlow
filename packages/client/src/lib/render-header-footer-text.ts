import type { HeaderFooterContext } from '@dockflow/plugin-sheet/functions/sheet-page-setup';

/**
 * Index after a font code at `i` (&"name,style", &Kcolour, &<size>,
 * &B/&I/&U toggles), or null when `code` is not a font code.
 */
function skipFontCode(text: string, i: number, code: string): number | null {
  const upper = code.toUpperCase();
  if (code === '"') {
    const end = text.indexOf('"', i + 1);
    return end === -1 ? text.length : end;
  }
  if (upper === 'K') {
    const rest = text.slice(i + 1);
    const match = /^[0-9A-Fa-f]{6}/.exec(rest) ?? /^\d{2}[+-]\d{3}/.exec(rest);
    return match ? i + match[0].length : i;
  }
  if (/\d/.test(code)) {
    let j = i;
    while (j + 1 < text.length && /\d/.test(text[j + 1] as string)) j++;
    return j;
  }
  return 'BIUESXY'.includes(upper) ? i : null;
}

/**
 * Expand Excel header/footer codes for one page. Returns the
 * left/centre/right sections. Font codes (&"name,style", &size,
 * &Kcolour, &B/&I/&U toggles) are stripped for the text rendering;
 * &G reports `hasPicture` and renders as empty text.
 */
export function renderHeaderFooterText(
  text: string,
  context: HeaderFooterContext & { sheetName: string },
): { left: string; center: string; right: string; hasPicture: boolean } {
  const when = context.date ? new Date(context.date) : new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const replacements = new Map<string, string>([
    ['P', String(context.page)],
    ['N', String(context.pages)],
    ['D', `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`],
    ['T', `${pad(when.getHours())}:${pad(when.getMinutes())}`],
    ['F', context.fileName ?? ''],
    ['A', context.sheetName],
    ['Z', context.path ?? ''],
    ['&', '&'],
  ]);
  const sections = { left: '', center: '', right: '' };
  let current: keyof typeof sections = 'center';
  let hasPicture = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (ch !== '&') {
      sections[current] += ch;
      continue;
    }
    const code = text[i + 1];
    if (code === undefined) break;
    i++;
    const upper = code.toUpperCase();
    if (upper === 'L' || upper === 'C' || upper === 'R') {
      current = upper === 'L' ? 'left' : upper === 'C' ? 'center' : 'right';
    } else if (upper === 'G') {
      hasPicture = true;
    } else if (replacements.has(upper)) {
      sections[current] += replacements.get(upper);
    } else {
      const skipped = skipFontCode(text, i, code);
      if (skipped === null) sections[current] += `&${code}`;
      else i = skipped;
    }
  }
  return { ...sections, hasPicture };
}
