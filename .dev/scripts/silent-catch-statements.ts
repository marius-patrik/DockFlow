import type { Token } from './merge-artefacts';

/** Split a block's inner tokens into top-level statements. */
export function statements(tokens: Token[], from: number, to: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let start = from;
  let depth = 0;
  for (let i = from; i < to; i += 1) {
    const v = tokens[i]?.value ?? '';
    if (['(', '[', '{'].includes(v)) depth += 1;
    else if ([')', ']', '}'].includes(v)) depth -= 1;
    else if (v === ';' && depth === 0) {
      if (i > start) out.push([start, i]);
      start = i + 1;
    }
  }
  if (to > start) out.push([start, to]);
  return out;
}
