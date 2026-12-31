import { describe, expect, test } from 'bun:test';
import type { RemoteServerEntry } from '../../../packages/lib/src/remote-servers/remote-server-types';
import { completeRemoteLoginChallenge } from '../../../plugins/remote/functions/remote-servers/ssh-login/complete-remote-login-challenge';

const entry: RemoteServerEntry = {
  id: 'box',
  name: 'Box',
  origin: 'http://127.0.0.1:15173',
  authMethod: 'ssh-key',
  transport: 'ssh-forward',
  ssh: {
    hostname: 'box.example',
    username: 'user',
    port: 22,
    identityFile: '~/.ssh/work',
    proxyJump: null,
    alias: null,
  },
  color: null,
  icon: null,
};

const SIGNATURE =
  '-----BEGIN SSH SIGNATURE-----\nU1NIU0lH\n-----END SSH SIGNATURE-----';

function recordingFetch(responses: { ok: boolean; status: number; body: unknown }[]) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const fetchFn = async (url: string, init: { body: string }) => {
    calls.push({ url, body: JSON.parse(init.body) as Record<string, unknown> });
    const next = responses[calls.length - 1]!;
    return { ok: next.ok, status: next.status, json: async () => next.body };
  };
  return { calls, fetchFn };
}

describe('remote login challenge (client)', () => {
  test('challenge -> local sign -> verify; only the signature travels', async () => {
    const { calls, fetchFn } = recordingFetch([
      { ok: true, status: 200, body: { challenge: 'chal-123', challengeId: 'c1' } },
      {
        ok: true,
        status: 200,
        body: { ok: true, verifiedUsername: 'user', user: { id: 'u1', name: 'User' } },
      },
    ]);
    const signed: string[] = [];
    const result = await completeRemoteLoginChallenge({
      entry,
      username: 'user',
      sign: async (challenge) => {
        signed.push(challenge);
        return SIGNATURE;
      },
      fetchFn,
    });
    expect(result).toEqual({
      verifiedIdentity: 'user',
      user: { userId: 'u1', username: 'User' },
    });
    expect(signed).toEqual(['chal-123']);
    expect(calls.map((c) => c.url)).toEqual([
      'http://127.0.0.1:15173/api/remote-login/challenge',
      'http://127.0.0.1:15173/api/remote-login/verify',
    ]);
    expect(calls[0]!.body).toEqual({ username: 'user' });
    // Strict server contract: exactly challengeId + signature.
    expect(calls[1]!.body).toEqual({ challengeId: 'c1', signature: SIGNATURE });
    // Exactly these fields travel: no secret-shaped field is ever sent.
    expect(calls.map((c) => Object.keys(c.body).sort())).toEqual([
      ['username'],
      ['challengeId', 'signature'],
    ]);
  });

  test('verify rejection and missing challenge are honest errors', async () => {
    const rejected = recordingFetch([
      { ok: true, status: 200, body: { challenge: 'chal-123', challengeId: 'c1' } },
      { ok: false, status: 401, body: { error: 'signature does not match' } },
    ]);
    await expect(
      completeRemoteLoginChallenge({
        entry,
        username: 'user',
        sign: async () => SIGNATURE,
        fetchFn: rejected.fetchFn,
      }),
    ).rejects.toThrow('signature does not match');

    const empty = recordingFetch([{ ok: true, status: 200, body: { junk: true } }]);
    await expect(
      completeRemoteLoginChallenge({
        entry,
        username: 'user',
        sign: async () => SIGNATURE,
        fetchFn: empty.fetchFn,
      }),
    ).rejects.toThrow('no usable login challenge');
    expect(empty.calls).toHaveLength(1);
  });
});
