import { CAMELOT_MAJOR, CAMELOT_MINOR, PITCH } from './music-automix';

/** Parse a Camelot code or key name into a Camelot code, else null. */
export function parseCamelot(raw: string): string | null {
  const text = (raw ?? '').trim();
  const code = text.match(/^(1[0-2]|[1-9])([AB])$/i);
  if (code) return `${Number(code[1])}${(code[2] as string).toUpperCase()}`;
  const named = text.match(/^([A-Ga-g])([#b♯♭]?)\s*(major|minor|maj|min|m)?$/i);
  if (!named) return null;
  const accidental =
    named[2] === '♯' ? '#' : named[2] === '♭' ? 'B' : (named[2] ?? '').toUpperCase();
  const pitch = PITCH[`${(named[1] as string).toUpperCase()}${accidental}`];
  if (pitch === undefined) return null;
  const minor = /^(minor|min|m)$/i.test(named[3] ?? '');
  return (minor ? CAMELOT_MINOR : CAMELOT_MAJOR)[pitch] ?? null;
}
