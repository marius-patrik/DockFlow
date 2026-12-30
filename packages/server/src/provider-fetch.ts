import { TRPCError } from '@trpc/server';
import { fetchUpstream } from './fetch-upstream';

export async function providerFetch<T>(url: string, accessToken: string): Promise<T> {
  // Shared fetcher: SSRF-checked hops, Authorization stripped if a
  // redirect leaves the provider origin, body capped while streaming.
  const result = await fetchUpstream(url, {
    headers: [
      ['authorization', `Bearer ${accessToken}`],
      ['accept', 'application/json'],
      ['user-agent', 'Dockflow'],
    ],
    maxBytes: 16 * 1024 * 1024,
    timeoutMs: 30_000,
  });
  if (result.status < 200 || result.status >= 300) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `Provider API returned ${result.status}`,
    });
  }
  return JSON.parse(Buffer.from(result.body).toString('utf8')) as T;
}
