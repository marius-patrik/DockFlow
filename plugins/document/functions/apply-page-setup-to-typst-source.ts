import {
  type DocumentPageSetup,
  PAPER_SIZES,
  pageMargins,
} from '@dockflow/plugin-document/functions/document';
import { gutterMarginAdjust } from '@dockflow/plugin-document/functions/gutter-margin-adjust';
import { layoutTypst } from '@dockflow/plugin-document/functions/layout-typst';

function typstCm(value: number): string {
  return `${Number(value.toFixed(3))}cm`;
}

/**
 * Rewrite the `paper:` / `margin:` clauses of the first
 * `#set page(…)` in a generated Typst preamble so the full paper size
 * and per-side (or mirrored inside/outside) margins reach the
 * compiler. Sources whose page setup the server preamble already
 * expresses in full simply get the same values written back.
 */
export function applyPageSetupToTypstSource(source: string, setup: DocumentPageSetup): string {
  const margins = pageMargins(setup);
  const gutter = gutterMarginAdjust(setup);
  const top = margins.topCm + gutter.topCm;
  const left = margins.leftCm + gutter.leftCm;
  const marginClause = setup.mirroredMargins
    ? `margin: (top: ${typstCm(top)}, bottom: ${typstCm(margins.bottomCm)}, inside: ${typstCm(left)}, outside: ${typstCm(margins.rightCm)})`
    : `margin: (top: ${typstCm(top)}, bottom: ${typstCm(margins.bottomCm)}, left: ${typstCm(left)}, right: ${typstCm(margins.rightCm)})`;
  const paper = PAPER_SIZES[setup.paper];
  const { pageClauses, lines } = layoutTypst(setup, paper);
  const marker = '#set page(';
  const at = source.indexOf(marker);
  if (at === -1) return source;
  let depth = 0;
  let end = -1;
  for (let i = at + marker.length - 1; i < source.length; i += 1) {
    if (source[i] === '(') depth += 1;
    else if (source[i] === ')') {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end === -1) return source;
  let clauses = source.slice(at + marker.length, end);
  clauses = clauses.replace(/margin:\s*(\([^)]*\)|[0-9.]+cm)/, marginClause);
  if (setup.customPaperCm) {
    clauses = clauses.replace(/paper:\s*"[^"]*",?\s*/, '');
  } else {
    clauses = clauses.replace(/paper:\s*"[^"]*"/, `paper: "${setup.paper}"`);
  }
  const extra = pageClauses.filter((clause) => !clauses.includes(clause.split(':')[0] ?? ''));
  if (extra.length) clauses = `${clauses.replace(/,?\s*$/, '')}, ${extra.join(', ')}`;
  const rewritten = `${source.slice(0, at)}${marker}${clauses})${source.slice(end + 1)}`;
  if (!lines.length || lines.every((line) => rewritten.includes(line))) return rewritten;
  const firstBreak = rewritten.indexOf('\n');
  return `${rewritten.slice(0, firstBreak)}\n${lines.join('\n')}${rewritten.slice(firstBreak)}`;
}
