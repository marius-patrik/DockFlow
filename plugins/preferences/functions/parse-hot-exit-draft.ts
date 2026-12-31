import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { HOT_EXIT_MAX_AGE_MS, HOT_EXIT_MAX_BYTES } from './hot-exit-draft';

export function parseHotExitDraft(raw: unknown, now: number = Date.now()): string | null {
  if (typeof raw !== 'string' || raw.length > HOT_EXIT_MAX_BYTES + 64) return null;
  try {
    const parsed = JSON.parse(raw) as { content?: unknown; savedAt?: unknown };
    if (typeof parsed.savedAt === 'number' && now - parsed.savedAt > HOT_EXIT_MAX_AGE_MS) {
      return null;
    }
    return typeof parsed.content === 'string' && parsed.content.length <= HOT_EXIT_MAX_BYTES
      ? parsed.content
      : null;
  } catch (error) {
    ignoreCaughtError(
      'parse hot-exit draft',
      error,
      'a corrupt stored draft reads as no draft to restore',
    );
    return null;
  }
}
