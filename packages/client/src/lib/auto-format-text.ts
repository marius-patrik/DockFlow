import { FRACTIONS, SUPERSCRIPT } from '@dockflow/plugin-slide/functions/slide-editing';

/** Fractions and ordinal suffixes as you type. */
export function autoFormatText(text: string): string {
  let next = text.replace(
    /\b(1\/2|1\/4|3\/4|1\/3|2\/3|1\/5|2\/5|3\/5|4\/5|1\/6|5\/6|1\/8|3\/8|5\/8|7\/8)\b/g,
    (fraction) => FRACTIONS[fraction] ?? fraction,
  );
  next = next.replace(/\b(\d+)(st|nd|rd|th)\b/gi, (_m, digits: string, suffix: string) => {
    const raised = suffix
      .toLowerCase()
      .split('')
      .map((letter) => SUPERSCRIPT[letter] ?? letter)
      .join('');
    return digits + raised;
  });
  return next;
}
