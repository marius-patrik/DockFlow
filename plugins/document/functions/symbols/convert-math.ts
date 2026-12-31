import { MATH_COMMANDS, SUBSCRIPTS, SUPERSCRIPTS } from './equation-and-ink';
import { readGroup } from './read-group';

export function convertMath(source: string, mode: 'preview' | 'typst'): string {
  let out = '';
  let i = 0;
  while (i < source.length) {
    const char = source[i] ?? '';
    if (char === '\\') {
      const match = /^\\([A-Za-z]+)/.exec(source.slice(i));
      if (!match?.[1]) {
        i += 1;
        continue;
      }
      const command = match[1];
      i += match[0].length;
      if (command === 'frac' || command === 'binom') {
        const numerator = readGroup(source, i);
        const denominator = readGroup(source, numerator.next);
        i = denominator.next;
        const top = convertMath(numerator.text, mode);
        const bottom = convertMath(denominator.text, mode);
        out +=
          mode === 'preview'
            ? command === 'binom'
              ? `(${top} choose ${bottom})`
              : `(${top})/(${bottom})`
            : command === 'binom'
              ? `binom(${top}, ${bottom})`
              : `frac(${top}, ${bottom})`;
        continue;
      }
      if (command === 'sqrt') {
        let degree = '';
        if (source[i] === '[') {
          const close = source.indexOf(']', i);
          if (close > i) {
            degree = convertMath(source.slice(i + 1, close), mode);
            i = close + 1;
          }
        }
        const radicand = readGroup(source, i);
        i = radicand.next;
        const inner = convertMath(radicand.text, mode);
        out +=
          mode === 'preview'
            ? degree
              ? `${degree}√(${inner})`
              : `√(${inner})`
            : degree
              ? `root(${degree}, ${inner})`
              : `sqrt(${inner})`;
        continue;
      }
      const known = MATH_COMMANDS[command];
      const rendered = known ? known[mode] : command;
      // Typst math identifiers need separation from a preceding letter
      // (`i pi`, not `ipi`).
      if (mode === 'typst' && /[A-Za-z0-9]$/.test(out) && /^[A-Za-z]/.test(rendered)) out += ' ';
      out += rendered;
      if (mode === 'typst' && known?.typst && source[i] !== '^' && source[i] !== '_') out += ' ';
      continue;
    }
    if (char === '^' || char === '_') {
      const group = readGroup(source, i + 1);
      i = group.next;
      const inner = convertMath(group.text, mode);
      if (mode === 'typst') {
        out += group.text.length > 1 ? `${char}(${inner})` : `${char}${inner}`;
      } else {
        const map = char === '^' ? SUPERSCRIPTS : SUBSCRIPTS;
        out += [...inner].every((ch) => map[ch])
          ? [...inner].map((ch) => map[ch]).join('')
          : `${char}(${inner})`;
      }
      continue;
    }
    if (char === '{') {
      const group = readGroup(source, i);
      i = group.next;
      const inner = convertMath(group.text, mode);
      out += mode === 'typst' ? `(${inner})` : inner;
      continue;
    }
    if (char === '}') {
      i += 1;
      continue;
    }
    if (mode === 'typst' && (char === '#' || char === '$' || char === '@')) {
      i += 1;
      continue;
    }
    // Typst math reads a letter run as one identifier (`ac` is an
    // unknown variable); separate consecutive plain letters.
    if (mode === 'typst' && /[A-Za-z]/.test(char) && /[A-Za-z]$/.test(out)) out += ' ';
    out += char;
    i += 1;
  }
  return mode === 'typst' ? out.replace(/\s+/g, ' ').trim() : out;
}
