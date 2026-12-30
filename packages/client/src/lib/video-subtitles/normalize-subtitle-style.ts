import { clamp } from './clamp';
import { DEFAULT_SUBTITLE_STYLE, type SubtitleStyle } from './part-01';

export function normalizeSubtitleStyle(
  input: Partial<SubtitleStyle> | null | undefined,
): SubtitleStyle {
  const raw = input ?? {};
  const colour = (value: unknown, fallback: string) =>
    typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  return {
    fontFamily:
      typeof raw.fontFamily === 'string' && /^[\w\s,'"-]+$/.test(raw.fontFamily)
        ? raw.fontFamily.slice(0, 120)
        : DEFAULT_SUBTITLE_STYLE.fontFamily,
    fontSizePercent: clamp(raw.fontSizePercent ?? 100, 50, 300, 100),
    color: colour(raw.color, DEFAULT_SUBTITLE_STYLE.color),
    backgroundColor: colour(raw.backgroundColor, DEFAULT_SUBTITLE_STYLE.backgroundColor),
    backgroundOpacity: clamp(raw.backgroundOpacity ?? 0.55, 0, 1, 0.55),
    outlineColor: colour(raw.outlineColor, DEFAULT_SUBTITLE_STYLE.outlineColor),
    outlineWidthPx: clamp(raw.outlineWidthPx ?? 1, 0, 4, 1),
    bold: raw.bold === true,
    bottomOffsetPercent: clamp(raw.bottomOffsetPercent ?? 4, 0, 45, 4),
  };
}
