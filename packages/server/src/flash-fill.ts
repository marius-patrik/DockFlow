import type { FlashFillResult } from './sheet-what-if';

/**
 * Flash Fill: infer the transform from examples (substring between fixed
 * delimiters, prefix/suffix, case change, constant concatenation) and
 * apply it to the remaining source values. Unmatched rows are reported,
 * never guessed.
 */
export function flashFill(input: {
  examples: { source: string; filled: string }[];
  sources: string[];
}): FlashFillResult {
  const { examples, sources } = input;
  if (examples.length === 0) throw new Error('Flash Fill needs at least one example');
  type Transform = { name: string; apply: (source: string) => string | null };
  const candidates: Transform[] = [];
  const first = examples[0] as { source: string; filled: string };
  // Case transforms.
  candidates.push(
    { name: 'uppercase', apply: (s) => s.toUpperCase() },
    { name: 'lowercase', apply: (s) => s.toLowerCase() },
    {
      name: 'capitalize',
      apply: (s) => s.replace(/\b\w/g, (ch) => ch.toUpperCase()),
    },
  );
  // Substring: filled occurs inside source at a delimiter-bounded span.
  const at = first.source.indexOf(first.filled);
  if (at >= 0 && first.filled.length > 0) {
    const before = first.source.slice(0, at);
    const after = first.source.slice(at + first.filled.length);
    const lastDelim = (text: string) => text.match(/[^A-Za-z0-9]*$/)?.[0] ?? '';
    const firstDelim = (text: string) => text.match(/^[^A-Za-z0-9]*/)?.[0] ?? '';
    const prefixDelim = lastDelim(before);
    const suffixDelim = firstDelim(after);
    candidates.push({
      name: 'extract between delimiters',
      apply: (s) => {
        let start = 0;
        if (prefixDelim) {
          const i = s.indexOf(prefixDelim);
          if (i < 0) return null;
          start = i + prefixDelim.length;
        }
        let end = s.length;
        if (suffixDelim) {
          const i = s.indexOf(suffixDelim, start);
          if (i < 0) return null;
          end = i;
        }
        const out = s.slice(start, end);
        return out.length > 0 ? out : null;
      },
    });
    // Word position: nth whitespace-separated token.
    const tokens = first.source.split(/\s+/);
    const tokenIndex = tokens.indexOf(first.filled);
    if (tokenIndex >= 0) {
      candidates.push({
        name: `word ${tokenIndex + 1}`,
        apply: (s) => s.split(/\s+/)[tokenIndex] ?? null,
      });
    }
  }
  // Constant prefix/suffix around the whole source.
  if (first.filled.endsWith(first.source) && first.filled.length > first.source.length) {
    const prefix = first.filled.slice(0, first.filled.length - first.source.length);
    candidates.push({ name: 'add prefix', apply: (s) => `${prefix}${s}` });
  }
  if (first.filled.startsWith(first.source) && first.filled.length > first.source.length) {
    const suffix = first.filled.slice(first.source.length);
    candidates.push({ name: 'add suffix', apply: (s) => `${s}${suffix}` });
  }
  const chosen = candidates.find((candidate) =>
    examples.every((example) => candidate.apply(example.source) === example.filled),
  );
  if (!chosen) {
    return {
      values: sources.map(() => null),
      pattern: 'no pattern recognised',
      matched: 0,
      unmatched: sources.map((_, i) => i),
    };
  }
  const values = sources.map((source) => chosen.apply(source));
  const unmatched = values.flatMap((value, i) => (value === null ? [i] : []));
  return {
    values,
    pattern: chosen.name,
    matched: values.length - unmatched.length,
    unmatched,
  };
}
