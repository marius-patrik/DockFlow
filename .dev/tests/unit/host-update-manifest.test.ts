import { describe, expect, test } from 'bun:test';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { buildHostUpdateManifest } from '../../scripts/build-host-update-manifest';
import { parseHostUpdateManifest } from '../../scripts/parse-host-update-manifest';
import { parseMinisignPublicKey } from '../../scripts/parse-minisign-public-key';
import { verifyMinisignSignature } from '../../scripts/verify-minisign-signature';

const SHA256_A = 'a'.repeat(64);
const SHA256_B = 'b'.repeat(64);

/**
 * A real Ed25519 keypair dressed in the exact minisign/Tauri
 * formats: base64-wrapped public-key file and base64-wrapped
 * signature file, `ED` prehashed like the Tauri signer (legacy
 * `Ed` covered too). This is the same shape CI produces with the
 * shipped updater key, so verification here proves the host path.
 */
function minisignFixture(algorithm: 'ED' | 'Ed' = 'ED') {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const spki = publicKey.export({ type: 'spki', format: 'der' }) as Buffer;
  const rawPublic = spki.subarray(spki.length - 32);
  const keyId = Buffer.from('0123456789abcdef', 'hex');
  const pubkeyText =
    `untrusted comment: minisign public key: ${keyId.toString('hex').toUpperCase()}\n` +
    `${Buffer.concat([Buffer.from('Ed'), keyId, rawPublic]).toString('base64')}\n`;
  const publicKeyWrapped = Buffer.from(pubkeyText).toString('base64');
  const signMessage = (message: Buffer, trustedComment: string): string => {
    const signed = algorithm === 'ED' ? createHash('blake2b512').update(message).digest() : message;
    const signature = sign(null, signed, privateKey);
    const global = sign(
      null,
      Buffer.concat([signature, Buffer.from(trustedComment, 'utf8')]),
      privateKey,
    );
    const text =
      'untrusted comment: signature from tauri secret key\n' +
      `${Buffer.concat([Buffer.from(algorithm), keyId, signature]).toString('base64')}\n` +
      `trusted comment: ${trustedComment}\n${global.toString('base64')}\n`;
    return Buffer.from(text).toString('base64');
  };
  return { keyId: keyId.toString('hex'), publicKeyWrapped, pubkeyText, signMessage };
}

describe('host update manifest (signing key reuse, D1)', () => {
  test('builder keeps host assets sorted with urls, digests and sizes', () => {
    const manifest = buildHostUpdateManifest({
      version: '0.1.4121',
      tag: 'v0.1.4121',
      sha: 'abc123',
      channel: 'stable',
      pubDate: '2026-12-29T00:00:00.000Z',
      assets: [
        { name: 'dockflow-web-v0.1.4121.tar.gz', sha256: SHA256_B, size: 200 },
        { name: 'dockflow-client-v0.1.4121-linux-x64.AppImage', sha256: SHA256_A, size: 300 },
        { name: 'dockflow-server-v0.1.4121-linux-x64.tar.gz', sha256: SHA256_A, size: 100 },
        { name: 'dockflow-server-v0.1.4121-linux-x64.tar.gz.sig', sha256: SHA256_B, size: 10 },
        { name: 'SHA256SUMS', sha256: SHA256_B, size: 10 },
      ],
    });
    expect(manifest).toEqual({
      schema: 1,
      kind: 'dockflow-host-update',
      channel: 'stable',
      version: '0.1.4121',
      tag: 'v0.1.4121',
      sha: 'abc123',
      pub_date: '2026-12-29T00:00:00.000Z',
      assets: {
        'dockflow-server-v0.1.4121-linux-x64.tar.gz': {
          url: 'https://github.com/marius-patrik/DockFlow/releases/download/v0.1.4121/dockflow-server-v0.1.4121-linux-x64.tar.gz',
          sha256: SHA256_A,
          size: 100,
        },
        'dockflow-web-v0.1.4121.tar.gz': {
          url: 'https://github.com/marius-patrik/DockFlow/releases/download/v0.1.4121/dockflow-web-v0.1.4121.tar.gz',
          sha256: SHA256_B,
          size: 200,
        },
      },
    });
    expect(parseHostUpdateManifest(JSON.parse(JSON.stringify(manifest)))).toEqual(manifest);
  });

  test('builder honours a configured repo slug and dev channel', () => {
    const manifest = buildHostUpdateManifest({
      version: '0.1.9',
      tag: 'v0.1.9-dev',
      sha: 'def456',
      channel: 'dev',
      pubDate: '2026-12-29T00:00:00.000Z',
      repoSlug: 'example/dockflow-fork',
      assets: [
        { name: 'dockflow-server-v0.1.9-dev-macos-arm64.tar.gz', sha256: SHA256_A, size: 1 },
      ],
    });
    expect(manifest.channel).toBe('dev');
    expect(manifest.assets['dockflow-server-v0.1.9-dev-macos-arm64.tar.gz']?.url).toBe(
      'https://github.com/example/dockflow-fork/releases/download/v0.1.9-dev/dockflow-server-v0.1.9-dev-macos-arm64.tar.gz',
    );
  });

  test('builder and parser reject empty, digest-less and off-channel manifests', () => {
    const base = {
      version: '0.1.1',
      tag: 'v0.1.1',
      sha: 'abc',
      channel: 'stable',
      pubDate: '2026-12-29T00:00:00.000Z',
    };
    expect(() => buildHostUpdateManifest({ ...base, assets: [] })).toThrow('no host assets');
    expect(() =>
      buildHostUpdateManifest({
        ...base,
        assets: [{ name: 'dockflow-server-v0.1.1-linux-x64.tar.gz', sha256: 'nope', size: 1 }],
      }),
    ).toThrow('no valid sha256');
    expect(() =>
      buildHostUpdateManifest({
        ...base,
        channel: 'nightly',
        assets: [{ name: 'dockflow-server-v0.1.1-linux-x64.tar.gz', sha256: SHA256_A, size: 1 }],
      }),
    ).toThrow('not one of stable|dev|pinned');
    expect(() => buildHostUpdateManifest({ ...base, tag: 'v1', assets: [] })).toThrow(
      'does not match version',
    );
    expect(() =>
      parseHostUpdateManifest({
        schema: 1,
        kind: 'dockflow-host-update',
        channel: 'stable',
        version: '0.1.1',
        tag: 'v0.1.1',
        sha: 'abc',
        pub_date: 'x',
        assets: {
          'dockflow-server-v0.1.1-linux-x64.tar.gz': {
            url: 'http://example.com/a.tar.gz',
            sha256: SHA256_A,
            size: 1,
          },
        },
      }),
    ).toThrow('no https url');
  });

  test('minisign ED signature verifies over exact manifest bytes', () => {
    const fixture = minisignFixture('ED');
    const manifest = Buffer.from('{"kind":"dockflow-host-update"}\n');
    const signature = fixture.signMessage(
      manifest,
      'timestamp:1798570590\tfile:host-manifest.json',
    );
    expect(parseMinisignPublicKey(fixture.publicKeyWrapped).keyId).toBe(fixture.keyId);
    expect(parseMinisignPublicKey(fixture.pubkeyText).keyId).toBe(fixture.keyId);
    expect(
      verifyMinisignSignature({
        message: manifest,
        signature,
        publicKey: fixture.publicKeyWrapped,
      }),
    ).toEqual({
      keyId: fixture.keyId,
      trustedComment: 'timestamp:1798570590\tfile:host-manifest.json',
    });
  });

  test('legacy Ed signature verifies, tampered bytes and comments fail closed', () => {
    const fixture = minisignFixture('Ed');
    const manifest = Buffer.from('{"version":"0.0.4121"}\n');
    const signature = fixture.signMessage(manifest, 'timestamp:1\tfile:host-manifest.json');
    expect(
      verifyMinisignSignature({ message: manifest, signature, publicKey: fixture.pubkeyText })
        .trustedComment,
    ).toContain('file:host-manifest.json');
    expect(() =>
      verifyMinisignSignature({
        message: Buffer.from('{"version":"0.0.9999"}\n'),
        signature,
        publicKey: fixture.publicKeyWrapped,
      }),
    ).toThrow('does not verify over the manifest bytes');
    const tamperedComment = Buffer.from(
      Buffer.from(signature, 'base64').toString('utf8').replace('timestamp:1', 'timestamp:2'),
    ).toString('base64');
    expect(() =>
      verifyMinisignSignature({
        message: manifest,
        signature: tamperedComment,
        publicKey: fixture.publicKeyWrapped,
      }),
    ).toThrow('trusted comment does not verify');
  });

  test('a signature from another key is rejected by key id', () => {
    const signer = minisignFixture('ED');
    const other = minisignFixture('ED');
    const manifest = Buffer.from('{}\n');
    const signature = signer.signMessage(manifest, 'timestamp:1\tfile:host-manifest.json');
    // Same key id in the fixture; swap in a foreign public key blob
    // by re-wrapping the other key under a different id line.
    const foreignText = Buffer.from(other.publicKeyWrapped, 'base64')
      .toString('utf8')
      .replace('0123456789ABCDEF', 'FEDCBA9876543210');
    const lines = foreignText.trim().split('\n');
    const blob = Buffer.from(lines[1] as string, 'base64');
    Buffer.from('fedcba9876543210', 'hex').copy(blob, 2);
    lines[1] = blob.toString('base64');
    const foreignWrapped = Buffer.from(`${lines.join('\n')}\n`).toString('base64');
    expect(() =>
      verifyMinisignSignature({ message: manifest, signature, publicKey: foreignWrapped }),
    ).toThrow('does not match public key id');
  });
});
