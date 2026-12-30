import { MUSIC_RATE_LIMITS } from '@dockflow/client/lib/music-privacy';
import { fetchUpstream } from './fetch-upstream';
import { RESPONSE_CACHE_MAX, responseCache } from './music-privacy';
import { bucketFor } from './music-privacy-bucket-for';

/**
 * Rate-limited, TTL-cached JSON fetch for remote music sources.
 * Exhausted budget or a provider 429 (Retry-After honoured) serves
 * the cached copy when present, otherwise null — never a retry storm.
 */
export async function musicRemoteFetchJson<T>(
  provider: string,
  url: string,
  extraHeaders: [string, string][] = [],
): Promise<T | null> {
  const budget = MUSIC_RATE_LIMITS[provider] ?? { perMinute: 60, burst: 10, cacheTtlMs: 300_000 };
  const cacheKey = `${provider}:${url}`;
  const cached = responseCache.get(cacheKey);
  if (cached && Date.now() - cached.at < cached.ttlMs) return cached.value as T;
  const bucket = bucketFor(provider);
  if (bucket.tryConsume(Date.now()) > 0) {
    return cached ? (cached.value as T) : null;
  }
  try {
    const result = await fetchUpstream(url, {
      headers: [
        ['accept', 'application/json'],
        ['user-agent', 'Dockflow/0.1 (music catalogue)'],
        ...extraHeaders,
      ],
      maxBytes: 4 * 1024 * 1024,
      timeoutMs: 15_000,
    });
    if (result.status === 429) {
      const retryAfter = result.headers.find(([name]) => name.toLowerCase() === 'retry-after')?.[1];
      const seconds = Number(retryAfter);
      bucket.backOff(Date.now(), Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 60_000);
      return cached ? (cached.value as T) : null;
    }
    if (result.status < 200 || result.status >= 300) return null;
    const value = JSON.parse(Buffer.from(result.body).toString('utf8')) as T;
    if (responseCache.size >= RESPONSE_CACHE_MAX) {
      const oldest = responseCache.keys().next().value;
      if (oldest) responseCache.delete(oldest);
    }
    responseCache.set(cacheKey, { at: Date.now(), ttlMs: budget.cacheTtlMs, value });
    return value;
  } catch {
    return cached ? (cached.value as T) : null;
  }
}
