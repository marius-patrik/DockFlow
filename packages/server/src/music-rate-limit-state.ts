import { MUSIC_RATE_LIMITS } from '@dockflow/client/lib/music-privacy';
import { bucketFor } from './music-privacy-bucket-for';

export function musicRateLimitState(): {
  provider: string;
  perMinute: number;
  burst: number;
  tokens: number;
  blockedForMs: number;
}[] {
  const now = Date.now();
  return Object.entries(MUSIC_RATE_LIMITS)
    .filter(([provider]) => provider !== 'default')
    .map(([provider, budget]) => ({
      provider,
      perMinute: budget.perMinute,
      burst: budget.burst,
      ...bucketFor(provider).state(now),
    }));
}
