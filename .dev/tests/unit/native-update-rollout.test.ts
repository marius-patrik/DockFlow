import { describe, expect, test } from 'bun:test';
import { captureMigrationSnapshot } from '../../../plugins/remote/functions/native-update/capture-migration-snapshot';
import { installSeed } from '../../../plugins/remote/functions/native-update/install-seed';
import { parseRolloutDirectives } from '../../../plugins/remote/functions/native-update/parse-rollout-directives';
import { restoreMigrationSnapshot } from '../../../plugins/remote/functions/native-update/restore-migration-snapshot';
import { rolloutBucket } from '../../../plugins/remote/functions/native-update/rollout-bucket';
import { rolloutVerdict } from '../../../plugins/remote/functions/native-update/rollout-verdict';

describe('staged rollout + migration notices (TODO row 69)', () => {
  test('directives parse out of notes, display copy stays human', () => {
    const parsed = parseRolloutDirectives(
      'Rollout: 25%\nFaster panels\nMigration: settings move to profiles\nMigration: layouts re-keyed',
    );
    expect(parsed.rolloutPercent).toBe(25);
    expect(parsed.migrations).toEqual(['settings move to profiles', 'layouts re-keyed']);
    expect(parsed.displayNotes).toBe('Faster panels');
  });

  test('plain notes are a full rollout with no migrations', () => {
    const parsed = parseRolloutDirectives('Bug fixes');
    expect(parsed.rolloutPercent).toBeNull();
    expect(parsed.migrations).toEqual([]);
    expect(rolloutVerdict('any-seed', '1.2.3', parsed.rolloutPercent)).toBe('eligible');
  });

  test('bucket is stable per install+version and spreads the cohort', () => {
    expect(rolloutBucket('seed-a', '2.0.0')).toBe(rolloutBucket('seed-a', '2.0.0'));
    const eligible = Array.from({ length: 400 }, (_, i) => `seed-${i}`).filter(
      (seed) => rolloutVerdict(seed, '2.0.0', 25) === 'eligible',
    ).length;
    expect(eligible).toBeGreaterThan(60);
    expect(eligible).toBeLessThan(140);
    expect(rolloutVerdict('seed-a', '2.0.0', 100)).toBe('eligible');
  });

  test('install seed mints once and persists', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    let mints = 0;
    const mint = () => `seed-${++mints}`;
    expect(installSeed(storage, mint)).toBe('seed-1');
    expect(installSeed(storage, mint)).toBe('seed-1');
    expect(mints).toBe(1);
  });

  test('migration snapshot captures settings mirrors and undo restores them', () => {
    const store = new Map<string, string>([
      ['dockflow-settings:u1', '{"values":{"a":1}}'],
      ['dockflow-settings', '{"values":{"a":0}}'],
      ['unrelated', 'keep'],
    ]);
    const storage = {
      get length() {
        return store.size;
      },
      key: (i: number) => [...store.keys()][i] ?? null,
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    const snapshot = captureMigrationSnapshot(storage);
    store.set('dockflow-settings:u1', '{"values":{"a":2}}');
    expect(restoreMigrationSnapshot(snapshot, storage)).toBe(2);
    expect(store.get('dockflow-settings:u1')).toBe('{"values":{"a":1}}');
    expect(store.get('unrelated')).toBe('keep');
  });
});
