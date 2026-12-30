import type { ListFormat } from './list-format';

/** True when the format differs from a plain bullet/numbered list. */
export function hasListFormat(format: ListFormat, ordered: boolean): boolean {
  if (ordered) {
    return (
      (format.numberFormat !== null && format.numberFormat !== 'decimal') ||
      format.multilevel ||
      (format.start !== null && format.start !== 1)
    );
  }
  return (
    format.bulletSymbol !== null || (format.bulletStyle !== null && format.bulletStyle !== 'disc')
  );
}
