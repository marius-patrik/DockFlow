import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { type CachedRenderer, RENDERERS_KEY } from './VideoCastSection';

export function loadCachedRenderers(): CachedRenderer[] {
  try {
    const parsed = JSON.parse(readScopedMirror(RENDERERS_KEY) ?? '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is CachedRenderer =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as CachedRenderer).descriptionUrl === 'string',
    );
  } catch (error) {
    ignoreCaughtError(
      'read cached video cast renderers',
      error,
      'an unreadable renderer cache reads as empty; discovery repopulates it',
    );
    return [];
  }
}
