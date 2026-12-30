import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

export function symbolFromCode(code: string): string {
  const trimmed = code.trim().replace(/^U\+/i, '');
  const value = Number.parseInt(trimmed, 16);
  if (!trimmed || Number.isNaN(value) || value < 0 || value > 0x10ffff) return '';
  try {
    return String.fromCodePoint(value);
  } catch (error) {
    ignoreCaughtError(
      'render symbol from code',
      error,
      'an out-of-range code point renders as empty',
    );
    return '';
  }
}
