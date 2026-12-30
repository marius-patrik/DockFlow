import { MUSIC_RATE_LIMITS, TokenBucket } from '@dockflow/plugin-music/functions/music-privacy';
import { buckets } from './music-privacy';

export function bucketFor(provider: string): TokenBucket {
  let bucket = buckets.get(provider);
  if (!bucket) {
    bucket = new TokenBucket(
      MUSIC_RATE_LIMITS[provider] ?? { perMinute: 60, burst: 10, cacheTtlMs: 300_000 },
      Date.now(),
    );
    buckets.set(provider, bucket);
  }
  return bucket;
}
