import { BULLET_STYLES, type ListFormat, NUMBER_FORMATS } from '@dockflow/lib/document/list-format';

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : null;
}

/** Validate/clamp raw node attrs into a ListFormat. */
export function normalizeListFormat(attrs: Record<string, unknown> | undefined): ListFormat {
  const symbol = attrs?.bulletSymbol;
  const start = attrs?.start;
  return {
    bulletStyle: oneOf(
      attrs?.listStyle,
      BULLET_STYLES.map((style) => style.id),
    ),
    bulletSymbol:
      typeof symbol === 'string' && symbol.length > 0 && [...symbol].length <= 2 ? symbol : null,
    numberFormat: oneOf(
      attrs?.listStyle,
      NUMBER_FORMATS.map((format) => format.id),
    ),
    multilevel: attrs?.multilevel === true,
    start:
      typeof start === 'number' && Number.isFinite(start)
        ? Math.min(9999, Math.max(0, Math.round(start)))
        : null,
  };
}
