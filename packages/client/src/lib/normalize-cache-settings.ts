import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import { type CacheSettings, DEFAULT_CACHE } from './video-streaming';
import { clamp } from './video-streaming-clamp';

export function normalizeCacheSettings(
  input: PartialUndefined<CacheSettings> | null | undefined,
): CacheSettings {
  return {
    liveMs: clamp(input?.liveMs, 0, 60_000, DEFAULT_CACHE.liveMs),
    fileMs: clamp(input?.fileMs, 0, 60_000, DEFAULT_CACHE.fileMs),
    discMs: clamp(input?.discMs, 0, 60_000, DEFAULT_CACHE.discMs),
    networkMs: clamp(input?.networkMs, 0, 60_000, DEFAULT_CACHE.networkMs),
  };
}
