import { describe, expect, test } from 'bun:test';
import type {
  KdfParams,
  VaultItemRecord,
  VaultRecord,
} from '@dockflow/plugin-keychain/functions/keychain-types';
import type { RouterInputs, RouterOutputs } from '../../../packages/client/src/lib/trpc';
import { keychainRouter } from '../../../packages/server/src/keychain';
import { checkHibpRateLimit } from '../../../packages/server/src/keychain/check-hibp-rate-limit';
import { itemToClient } from '../../../packages/server/src/keychain/item-to-client';
import {
  base64Input,
  itemFields,
  kdfParamsInput,
} from '../../../packages/server/src/keychain/keychain-inputs';
import { vaultToClient } from '../../../packages/server/src/keychain/vault-to-client';

/**
 * The plugin owns the vault/item wire shapes (no client/server
 * imports); these assertions keep them exact against the inferred
 * keychain router, so a router shape change fails typecheck here.
 */
type Exact<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type AssertTrue<T extends true> = T;
export type KeychainWireContract = [
  AssertTrue<Exact<NonNullable<RouterOutputs['keychain']['vault']['get']>, VaultRecord>>,
  AssertTrue<Exact<RouterOutputs['keychain']['items']['list']['items'][number], VaultItemRecord>>,
  AssertTrue<Exact<RouterInputs['keychain']['vault']['create']['kdfParams'], KdfParams>>,
];

describe('keychain server helpers', () => {
  test('router exposes vault, items, hibp, serviceKeys and shares in order', () => {
    expect(Object.keys(keychainRouter._def.procedures)).toEqual([
      'vault.get',
      'vault.create',
      'vault.updateWrapped',
      'vault.delete',
      'items.list',
      'items.create',
      'items.bulkCreate',
      'items.update',
      'items.trash',
      'items.restore',
      'items.deleteForever',
      'items.emptyTrash',
      'hibp.range',
      'serviceKeys.list',
      'serviceKeys.set',
      'serviceKeys.scrobbleAuthStart',
      'serviceKeys.scrobbleAuthFinish',
      'serviceKeys.test',
      'serviceKeys.remove',
      'shares.create',
      'shares.list',
      'shares.revoke',
      'shares.redeem',
    ]);
  });

  test('vaultToClient and itemToClient serialise dates and defaults', () => {
    const at = new Date('2026-12-27T00:00:00Z');
    const kdfParams = {
      algorithm: 'argon2id' as const,
      t: 3,
      m: 65536,
      p: 1,
      dkLen: 32 as const,
      version: 1 as const,
    };
    expect(
      vaultToClient({
        id: 'v1',
        userId: 'u1',
        kdfSalt: 'c2FsdA==',
        kdfParams,
        wrappedKey: 'd3JhcA==',
        recoverySalt: 'cmVj',
        recoveryWrappedKey: 'cmVjd3JhcA==',
        createdAt: at,
        updatedAt: at,
      } as never) as unknown,
    ).toEqual({
      id: 'v1',
      kdfSalt: 'c2FsdA==',
      kdfParams,
      wrappedKey: 'd3JhcA==',
      recoverySalt: 'cmVj',
      recoveryWrappedKey: 'cmVjd3JhcA==',
      createdAt: '2026-12-27T00:00:00.000Z',
      updatedAt: '2026-12-27T00:00:00.000Z',
    });
    const item = itemToClient({
      id: 'i1',
      vaultId: 'v1',
      userId: 'u1',
      type: 'login',
      title: 'Example',
      username: 'user',
      urls: null,
      folder: '',
      tags: null,
      favourite: false,
      encryptedPayload: 'Y2lwaGVy',
      trashedAt: null,
      createdAt: at,
      updatedAt: at,
    } as never);
    expect(item.urls.length).toBe(0);
    expect(item.tags.length).toBe(0);
    expect(item.trashedAt).toBeNull();
    expect(item.createdAt).toBe('2026-12-27T00:00:00.000Z');
  });

  test('input schemas keep their bounds', () => {
    expect(base64Input.safeParse('aGVsbG8=').success).toBe(true);
    expect(base64Input.safeParse('not base64!').success).toBe(false);
    expect(base64Input.safeParse('').success).toBe(false);
    expect(
      kdfParamsInput.safeParse({
        algorithm: 'argon2id',
        t: 3,
        m: 65536,
        p: 1,
        dkLen: 32 as const,
        version: 1 as const,
      }).success,
    ).toBe(true);
    expect(
      kdfParamsInput.safeParse({
        algorithm: 'argon2id',
        t: 0,
        m: 65536,
        p: 1,
        dkLen: 32 as const,
        version: 1 as const,
      }).success,
    ).toBe(false);
    expect(itemFields.type.safeParse('passkey').success).toBe(true);
    expect(itemFields.type.safeParse('bogus').success).toBe(false);
    expect(itemFields.title.safeParse('x'.repeat(501)).success).toBe(false);
  });

  test('checkHibpRateLimit allows 60 hits a minute, then refuses', () => {
    const userId = `rate-limit-test-${Date.now()}`;
    for (let i = 0; i < 60; i++) checkHibpRateLimit(userId);
    expect(() => checkHibpRateLimit(userId)).toThrow('Breach check rate limit');
    expect(() => checkHibpRateLimit(`${userId}-other`)).not.toThrow();
  });
});
