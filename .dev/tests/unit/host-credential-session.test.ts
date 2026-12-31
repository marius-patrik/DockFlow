import { describe, expect, test } from 'bun:test';
import { clearHostCredential } from '../../../packages/server/src/hosts/clear-host-credential';
import { getHostCredential } from '../../../packages/server/src/hosts/get-host-credential';
import { materialiseCredential } from '../../../packages/server/src/hosts/materialise-credential';
import { setHostCredential } from '../../../packages/server/src/hosts/set-host-credential';

describe('host credential session', () => {
  test('memory only, per user+host, clearable', () => {
    setHostCredential('u1', 7, { kind: 'password', secret: 'x' });
    expect(getHostCredential('u1', 7)?.kind).toBe('password');
    expect(getHostCredential('u2', 7)).toBeNull();
    clearHostCredential('u1', 7);
    expect(getHostCredential('u1', 7)).toBeNull();
  });
  test('materialises key + askpass, cleanup removes', async () => {
    const m = await materialiseCredential({
      kind: 'key',
      secret: '-----BEGIN OPENSSH PRIVATE KEY-----\nabc',
      passphrase: 'p',
    });
    expect(m.args).toContain('IdentitiesOnly=yes');
    expect(m.env.SSH_ASKPASS_REQUIRE).toBe('force');
    await m.cleanup();
  });
});
