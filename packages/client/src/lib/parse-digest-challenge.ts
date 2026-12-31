import type { DigestChallenge } from './video-streaming';

/** Parse a `WWW-Authenticate: Digest …` header value. */
export function parseDigestChallenge(header: string): DigestChallenge | null {
  if (!/^\s*Digest\s/i.test(header)) return null;
  const params = new Map<string, string>();
  for (const match of header.matchAll(/(\w+)=(?:"([^"]*)"|([^,\s]+))/g)) {
    params.set((match[1] ?? '').toLowerCase(), match[2] ?? match[3] ?? '');
  }
  const realm = params.get('realm');
  const nonce = params.get('nonce');
  if (!realm || !nonce) return null;
  const qops = (params.get('qop') ?? '').split(',').map((q) => q.trim());
  return {
    realm,
    nonce,
    qop: qops.includes('auth') ? 'auth' : (qops.find(Boolean) ?? null),
    algorithm: (params.get('algorithm') ?? 'MD5').toUpperCase(),
    opaque: params.get('opaque') ?? null,
    stale: params.get('stale')?.toLowerCase() === 'true',
  };
}
