import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { exportVideoState } from './export-video-state';
import type { VideoStateExport } from './video-session';
import { num } from './video-session-num';

export function importVideoState(json: string): {
  ok: boolean;
  state?: VideoStateExport | undefined;
  error?: string | undefined;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (error) {
    ignoreCaughtError('import video state', error, 'unparseable JSON is the invalid-input outcome');
    return { ok: false, error: 'not JSON' };
  }
  if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'not an object' };
  const r = parsed as Record<string, unknown>;
  if (r.version !== 1) return { ok: false, error: `unsupported version ${String(r.version)}` };
  const state = exportVideoState({
    session: r.session,
    fileStates: (r.fileStates ?? {}) as Record<string, unknown>,
    preferences: (r.preferences ?? {}) as Record<string, unknown>,
    now: num(r.exportedAt, 0, 0, Number.MAX_SAFE_INTEGER),
  });
  return { ok: true, state };
}
