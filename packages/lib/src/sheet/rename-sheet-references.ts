import { quoteSheetName } from '@dockflow/lib/sheet/quote-sheet-name';
import { REF_PATTERN } from '@dockflow/lib/sheet/sheet-reference-rewrite';

/**
 * Rewrite `oldName!` prefixes to `newName!` in a formula (sheet rename /
 * copy self-references). Quoted strings are untouched.
 */
export function renameSheetReferences(formula: string, oldName: string, newName: string): string {
  let out = '';
  let i = 0;
  while (i < formula.length) {
    const ch = formula[i] as string;
    if (ch === '"') {
      const end = formula.indexOf('"', i + 1);
      const stop = end === -1 ? formula.length : end + 1;
      out += formula.slice(i, stop);
      i = stop;
      continue;
    }
    const before = i === 0 ? '' : (formula[i - 1] as string);
    const match = /[A-Za-z0-9_.:]/.test(before) ? null : REF_PATTERN.exec(formula.slice(i));
    if (match && (match[1] !== undefined || match[2] !== undefined)) {
      const target = (match[1] as string | undefined)?.replace(/''/g, "'") ?? (match[2] as string);
      if (target.toLowerCase() === oldName.toLowerCase()) {
        const rest = match[0].slice(match[0].indexOf('!') + 1);
        out += `${quoteSheetName(newName)}!${rest}`;
        i += match[0].length;
        continue;
      }
    }
    out += ch;
    i += 1;
  }
  return out;
}
