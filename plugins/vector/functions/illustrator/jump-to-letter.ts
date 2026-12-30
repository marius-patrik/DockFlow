import type { NavStop } from './accessibility';

/** Jump to next stop whose name starts with the letter (diacritics-folded). */
export function jumpToLetter(
  stops: NavStop[],
  currentId: string | null,
  letter: string,
): NavStop | null {
  const fold = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const target = fold(letter).charAt(0);
  if (!target) return null;
  const start = stops.findIndex((s) => s.id === currentId);
  for (let step = 1; step <= stops.length; step++) {
    const stop = stops[(start + step + stops.length) % stops.length];
    if (stop && fold(stop.name).startsWith(target)) return stop;
  }
  return null;
}
