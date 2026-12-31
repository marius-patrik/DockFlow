import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { normaliseChain } from './normalise-chain';
import type { VideoChainPreset } from './video-effects';

/** Parse a saved preset; junk yields null, never a throw. */
export function parseChainPreset(raw: string | null | undefined): VideoChainPreset | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const name = (parsed as { name?: unknown }).name;
    return {
      name: typeof name === 'string' && name.trim() ? name.slice(0, 80) : 'Preset',
      entries: normaliseChain((parsed as { entries?: unknown }).entries),
    };
  } catch (error) {
    ignoreCaughtError(
      'parse video chain preset',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return null;
  }
}
