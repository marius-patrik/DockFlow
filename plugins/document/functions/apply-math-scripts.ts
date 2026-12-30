import { SUBSCRIPTS, SUPERSCRIPTS } from './autocorrect';

/** x^2 -> x², x_(n+1) -> x₍ₙ₊₁₎ style script conversion. */
export function applyMathScripts(text: string): string {
  return text
    .replace(/\^\(([^)]+)\)/g, (whole, inner: string) =>
      [...inner].every((ch) => SUPERSCRIPTS[ch])
        ? [...inner].map((ch) => SUPERSCRIPTS[ch]).join('')
        : whole,
    )
    .replace(/_\(([^)]+)\)/g, (whole, inner: string) =>
      [...inner].every((ch) => SUBSCRIPTS[ch])
        ? [...inner].map((ch) => SUBSCRIPTS[ch]).join('')
        : whole,
    )
    .replace(/\^([0-9n x+-])/g, (whole, ch: string) => SUPERSCRIPTS[ch] ?? whole)
    .replace(/_([0-9aeox+-])/g, (whole, ch: string) => SUBSCRIPTS[ch] ?? whole);
}
