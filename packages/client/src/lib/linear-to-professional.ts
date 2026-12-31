import { GREEK, SUB, SUPER } from '@dockflow/plugin-slide/functions/slide-comments-text';

/** Linear format → professional (Unicode math) rendering. Handles
 * ^/_ scripts (single char or parenthesised), Greek names, and
 * fraction slash. Unknown script characters stay in ^(…) form. */
export function linearToProfessional(linear: string): string {
  let out = linear.replace(/\\([A-Za-z]+)/g, (m, name: string) => GREEK[name] ?? m);
  const script = (map: Record<string, string>, marker: string) =>
    new RegExp(`\\${marker}(?:\\(([^)]*)\\)|(\\S))`, 'g');
  const convert =
    (map: Record<string, string>) => (_m: string, paren?: string, single?: string) => {
      const body = paren ?? single ?? '';
      const mapped = [...body].map((ch) => map[ch]);
      return mapped.every(Boolean)
        ? mapped.join('')
        : `^(${body})`.replace('^', map === SUB ? '_' : '^');
    };
  out = out.replace(script(SUPER, '^'), convert(SUPER));
  out = out.replace(script(SUB, '_'), convert(SUB));
  return out.replace(/\s*\/\s*/g, ' ⁄ ');
}
