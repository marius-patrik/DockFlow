import { describe, expect, test } from 'bun:test';
import { vaultHealth } from '@dockflow/plugin-keychain/functions/keychain-guidance/vault-health';

const login = (id: string, password: string, hasTotp = true, trashed = false) => ({
  id,
  password,
  hasTotp,
  trashed,
});

describe('vaultHealth', () => {
  test('strong unique logins with TOTP score 100 and read good', () => {
    const health = vaultHealth(
      [
        login('a', 'correct-horse-battery-staple-42!'),
        login('b', 'Tr0ub4dor&3xtra-long-passphrase'),
      ],
      { a: 0, b: 0 },
    );
    expect(health).toEqual({
      logins: 2,
      weak: 0,
      reused: 0,
      breached: 0,
      withoutTotp: 0,
      score: 100,
      level: 'good',
    });
  });

  test('weak, reused and breached logins count exactly and read critical', () => {
    const health = vaultHealth(
      [
        login('a', 'password', false),
        login('b', 'password', false),
        login('c', 'x9!unique-long-passphrase-7'),
      ],
      { a: 1200 },
    );
    expect(health.logins).toBe(3);
    expect(health.weak).toBe(2);
    expect(health.reused).toBe(2);
    expect(health.breached).toBe(1);
    expect(health.withoutTotp).toBe(2);
    expect(health.level).toBe('critical');
    expect(health.score).toBe(53);
  });

  test('trashed and empty-password logins never count', () => {
    const health = vaultHealth([login('a', 'password', false, true), login('b', '', false)], {
      a: 500,
    });
    expect(health.level).toBe('empty');
    expect(health.score).toBe(100);
    expect(health.breached).toBe(0);
  });

  test('missing TOTP alone reads attention with a small penalty', () => {
    const health = vaultHealth([login('a', 'correct-horse-battery-staple-42!', false)], {});
    expect(health.withoutTotp).toBe(1);
    expect(health.score).toBe(95);
    expect(health.level).toBe('attention');
  });
});
