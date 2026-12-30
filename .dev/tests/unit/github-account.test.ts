import { describe, expect, test } from 'bun:test';
import { formatSponsorTier } from '../../../packages/client/src/lib/format-sponsor-tier';
import { isArmoredGpgPublicKey } from '../../../packages/client/src/lib/is-armored-gpg-public-key';
import { isValidEmail } from '../../../packages/client/src/lib/is-valid-email';
import { parseSshPublicKey } from '../../../packages/client/src/lib/parse-ssh-public-key';
import { shortenKeyBlob } from '../../../packages/client/src/lib/shorten-key-blob';

const ED25519 =
  'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl user@host';

describe('github account helpers', () => {
  test('parses an ed25519 public key with comment', () => {
    const parsed = parseSshPublicKey(ED25519);
    expect(parsed?.type).toBe('ssh-ed25519');
    expect(parsed?.comment).toBe('user@host');
    expect(parsed?.bits).toBe(256);
  });

  test('rejects private keys, unknown types and short blobs', () => {
    expect(parseSshPublicKey('-----BEGIN OPENSSH PRIVATE KEY-----')).toBeNull();
    expect(parseSshPublicKey('ssh-dss AAAAB3NzaC1kc3MAAACBAMockMockMockMockMockMock')).toBeNull();
    expect(parseSshPublicKey('ssh-ed25519 AAAA')).toBeNull();
    expect(parseSshPublicKey('')).toBeNull();
  });

  test('validates emails', () => {
    expect(isValidEmail('owner@dockflow.app')).toBe(true);
    expect(isValidEmail('not-an-email')).toBe(false);
    expect(isValidEmail('a@b')).toBe(false);
    expect(isValidEmail('a b@c.eu')).toBe(false);
  });

  test('accepts only armored public GPG blocks', () => {
    expect(
      isArmoredGpgPublicKey(
        '-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nmQINBF\n-----END PGP PUBLIC KEY BLOCK-----',
      ),
    ).toBe(true);
    expect(
      isArmoredGpgPublicKey(
        '-----BEGIN PGP PRIVATE KEY BLOCK-----\n\nx\n-----END PGP PRIVATE KEY BLOCK-----',
      ),
    ).toBe(false);
  });

  test('formats sponsor tiers and shortens blobs', () => {
    expect(formatSponsorTier(5)).toBe('$5/month');
    expect(formatSponsorTier(null)).toBe('Custom amount');
    expect(shortenKeyBlob('AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVz')).toContain('…');
    expect(shortenKeyBlob('short')).toBe('short');
  });
});
