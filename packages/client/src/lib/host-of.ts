import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

export function hostOf(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`).hostname
      .toLowerCase()
      .replace(/\.$/, '');
  } catch (error) {
    ignoreCaughtError('parse login host', error, 'an unparseable URL is the invalid-input outcome');
    return null;
  }
}
