import { describe, expect, test } from 'bun:test';
import { SETTINGS_SCHEMA } from '../../../packages/lib/src/settings-schema';
import {
  bytesToBase64,
  CONCURRENCY_CLASSES,
  countByClass,
  DEFAULT_FILE_CATEGORIES,
  type ExplorerSettingsSchema,
  FILE_CLASSES,
  fingerprint,
  formatReplay,
  GIT_CLASSES,
  generateConcurrencyCases,
  generateExplorerData,
  generateFileCases,
  generateGitCases,
  generateSettingsOneAtATime,
  generateSettingsPairwise,
  generateTextCases,
  parseReplay,
  SeededRng,
  sampleWithFastCheck,
  settingArbitrary,
  settingsDefaults,
  settingsFieldTypeCounts,
  settingValueClasses,
  TEXT_CLASSES,
  textArbitrary,
} from '../../explorer/generate';

// Canonical schema, not raw settings.yaml: select options that
// enumerate a registry (general.startPanel -> panel catalogue)
// are derived in settings-schema.ts and absent from the YAML.
const schema: ExplorerSettingsSchema = SETTINGS_SCHEMA;
const allFields = schema.sections.flatMap((s) => s.fields.map((f) => ({ section: s, field: f })));

describe('explorer generation: seed and determinism', () => {
  test('same seed reproduces identical cases and fingerprint; different seed differs', () => {
    const a = generateExplorerData({ seed: 1735, settingsSchema: schema });
    const b = generateExplorerData({ seed: 1735, settingsSchema: schema });
    const c = generateExplorerData({ seed: 99, settingsSchema: schema });
    expect(a.manifest.fingerprint).toBe(b.manifest.fingerprint);
    expect(a.manifest.fingerprint).not.toBe(c.manifest.fingerprint);
    expect(a.seed).toEqual({
      seed: 1735,
      label: 'explorer-data',
      algorithm: 'explorer-generate/1',
    });
    expect(fingerprint(a.text)).toBe(fingerprint(b.text));
  }, 30_000);

  test('string seeds are stable and replay keys round-trip', () => {
    expect(generateTextCases({ seed: 'panel:editor' })).toEqual(
      generateTextCases({ seed: 'panel:editor' }),
    );
    expect(parseReplay(formatReplay(1735, 'settings', 42))).toEqual({
      seed: 1735,
      domain: 'settings',
      index: 42,
    });
    expect(() => parseReplay('seed=x;domain=;index=-1')).toThrow();
  });

  test('SeededRng streams are reproducible and bounded', () => {
    const a = new SeededRng(7);
    const b = new SeededRng(7);
    const streamA = Array.from({ length: 100 }, () => a.int(-5, 5));
    const streamB = Array.from({ length: 100 }, () => b.int(-5, 5));
    expect(streamA).toEqual(streamB);
    expect(Math.min(...streamA)).toBeGreaterThanOrEqual(-5);
    expect(Math.max(...streamA)).toBeLessThanOrEqual(5);
  });

  test('fast-check sampling replays from the recorded seed', async () => {
    const first = await sampleWithFastCheck(textArbitrary({ kind: 'number' }), 1735, 12);
    const second = await sampleWithFastCheck(textArbitrary({ kind: 'number' }), 1735, 12);
    expect(first).toEqual(second);
    expect(first).toHaveLength(12);
    const setting = await sampleWithFastCheck(
      settingArbitrary({ key: 'x', type: 'boolean', default: true }),
      1735,
      6,
    );
    expect(setting.every((v) => v === true || v === false || v === 'true')).toBe(true);
  });
});

describe('explorer generation: free text classes', () => {
  test('every declared class is present, max/over-max are exact', () => {
    const cases = generateTextCases({ seed: 1, kind: 'plain', maxLength: 20, randomCount: 5 });
    const byClass = countByClass(cases);
    for (const cls of TEXT_CLASSES) expect(byClass[cls.id]).toBeGreaterThan(0);
    const classValue = (classId: string) =>
      cases.find((c) => c.classId === classId)?.value as string;
    expect(classValue('empty')).toBe('');
    expect(classValue('whitespace').trim()).toBe('');
    expect([...classValue('max')]).toHaveLength(20);
    expect([...classValue('over-max')]).toHaveLength(21);
    expect(classValue('multiline')).toContain('\n');
    expect([...classValue('unicode')].some((c) => (c.codePointAt(0) ?? 0) > 127)).toBe(true);
    expect(classValue('path-like')).toContain('/');
    expect(Number.isFinite(Number(classValue('number-like')))).toBe(true);
    expect(cases.filter((c) => c.classId === 'random')).toHaveLength(5);
  });

  test('invalid-typed depends on the declared kind; bad limits fail closed', () => {
    const invalid = (kind: 'number' | 'email' | 'date') =>
      generateTextCases({ kind, randomCount: 0 }).find((c) => c.classId === 'invalid-typed');
    expect(invalid('number')?.value).toBe('12a.3.4');
    expect(invalid('email')?.value).toContain('@@');
    expect(invalid('date')?.value).toBe('2026-02-30');
    expect(() => generateTextCases({ maxLength: 0 })).toThrow(RangeError);
  });
});

describe('explorer generation: settings from the live schema', () => {
  test('every field type in settings.yaml is covered, unknown types throw', () => {
    const counts = settingsFieldTypeCounts(schema);
    expect(Object.values(counts).reduce((sum, n) => sum + n, 0)).toBe(allFields.length);
    expect(allFields.length).toBe(479);
    expect(() => settingValueClasses({ key: 'x', type: 'mystery' })).toThrow(/unknown/);
    expect(() => settingValueClasses({ key: 'x', type: 'select', options: [] })).toThrow();
  });

  test('enum all, bool both, numeric boundaries, string classes per field', () => {
    for (const { field } of allFields) {
      const classes = settingValueClasses(field);
      const ids = classes.map((c) => c.classId);
      if (field.type === 'select' || field.type === 'multiselect') {
        for (const option of field.options ?? []) {
          expect(ids).toContain(`enum:${option.value}`);
        }
        expect(ids).toContain('invalid-typed');
      } else if (field.type === 'boolean') {
        expect(classes.map((c) => c.value)).toContain(true);
        expect(classes.map((c) => c.value)).toContain(false);
      } else if (field.type === 'number' || field.type === 'slider') {
        for (const id of [
          'numeric-min',
          'numeric-max',
          'numeric-below-min',
          'numeric-above-max',
          'invalid-typed',
        ]) {
          expect(ids).toContain(id);
        }
        if (field.min !== undefined) {
          expect(classes.find((c) => c.classId === 'numeric-min')?.value).toBe(field.min);
          expect(
            classes.find((c) => c.classId === 'numeric-below-min')?.value as number,
          ).toBeLessThan(field.min);
        }
        if (field.max !== undefined) {
          expect(classes.find((c) => c.classId === 'numeric-max')?.value).toBe(field.max);
          expect(
            classes.find((c) => c.classId === 'numeric-above-max')?.value as number,
          ).toBeGreaterThan(field.max);
        }
      } else {
        for (const cls of TEXT_CLASSES) {
          if (cls.id === 'random') continue;
          expect(ids).toContain(`string-${cls.id}`);
        }
      }
    }
  });

  test('one-at-a-time: baseline plus exactly one changed field per case', () => {
    const cases = generateSettingsOneAtATime(schema, { seed: 1735 });
    expect(cases[0]?.classId).toBe('baseline');
    expect(cases[0]?.value.overrides).toEqual({});
    const expected =
      1 + allFields.reduce((sum, { field }) => sum + settingValueClasses(field).length, 0);
    expect(cases).toHaveLength(expected);
    for (const generated of cases.slice(1)) {
      expect(generated.value.fieldKeys).toHaveLength(1);
      expect(Object.keys(generated.value.overrides)).toEqual(generated.value.fieldKeys);
    }
    const defaults = settingsDefaults(schema);
    expect(Object.keys(defaults)).toHaveLength(allFields.length);
  });

  test('pairwise: every same-section field pair exactly once, values non-default', () => {
    const cases = generateSettingsPairwise(schema, { seed: 1735 });
    const expectedPairs = new Set<string>();
    for (const section of schema.sections) {
      for (let i = 0; i < section.fields.length; i++) {
        for (let j = i + 1; j < section.fields.length; j++) {
          expectedPairs.add(`${section.id}:${section.fields[i]?.key}+${section.fields[j]?.key}`);
        }
      }
    }
    expect(cases).toHaveLength(expectedPairs.size);
    const seen = new Set(cases.map((c) => `${c.value.surface}:${c.value.fieldKeys.join('+')}`));
    expect(seen).toEqual(expectedPairs);
    const defaults = settingsDefaults(schema);
    const hasNonDefault = new Map(
      allFields.map(({ field }) => [
        field.key,
        settingValueClasses(field).some(
          (c) =>
            c.expectation !== 'invalid' &&
            JSON.stringify(c.value) !== JSON.stringify(defaults[field.key]),
        ),
      ]),
    );
    for (const generated of cases) {
      expect(generated.value.fieldKeys).toHaveLength(2);
      expect(generated.expectation).toBe('valid');
      for (const key of generated.value.fieldKeys) {
        expect(key in generated.value.overrides).toBe(true);
        // Non-default wherever the field has a non-default valid class.
        if (hasNonDefault.get(key)) {
          expect(generated.value.overrides[key]).not.toEqual(defaults[key]);
        }
      }
    }
  }, 30_000);
});

describe('explorer generation: files, git, concurrency', () => {
  test('every file class per category, incl. corrupt/secret/unicode/deep', () => {
    const cases = generateFileCases({ seed: 1735 });
    for (const category of DEFAULT_FILE_CATEGORIES) {
      const inCategory = cases.filter((c) => c.value.category === category.id);
      for (const cls of FILE_CLASSES) {
        if (cls.id === 'random') continue;
        expect(inCategory.some((c) => c.classId === cls.id)).toBe(true);
      }
    }
    const secret = cases.filter((c) => c.classId === 'binary-secret-named');
    expect(secret.length).toBe(DEFAULT_FILE_CATEGORIES.length);
    expect(secret.every((c) => c.value.content.kind === 'base64')).toBe(true);
    const deep = cases.find((c) => c.classId === 'deep-path');
    expect(deep?.value.path.split('/')).toHaveLength(13);
    const large = cases.find((c) => c.classId === 'large');
    expect(large?.value.content.kind).toBe('descriptor-only');
    expect(large?.value.content.sizeBytes).toBeGreaterThan(10 * 1024 * 1024);
    const longName = cases.find((c) => c.classId === 'long-name');
    expect([...(longName?.value.name ?? '')]).toHaveLength(255);
    expect(bytesToBase64([0x89, 0x50, 0x4e, 0x47])).toBe('iVBORw==');
    // All-extensions mode multiplies per extension, deterministically.
    const all = generateFileCases({ seed: 1735, allExtensions: true, randomCount: 0 });
    const extensionCount = DEFAULT_FILE_CATEGORIES.reduce((s, c) => s + c.extensions.length, 0);
    expect(all).toHaveLength(extensionCount * (FILE_CLASSES.length - 1));
  });

  test('git descriptors cover every state class with porcelain + setup steps', () => {
    const cases = generateGitCases({ seed: 1735 });
    const byClass = countByClass(cases);
    for (const cls of GIT_CLASSES) expect(byClass[cls.id]).toBe(1);
    const byId = (id: string) => cases.find((c) => c.classId === id)?.value;
    expect(byId('clean')?.expectedPorcelain).toEqual([]);
    expect(byId('conflicted')?.expectedPorcelain).toEqual(['UU src/app.ts']);
    expect(byId('detached')?.head.kind).toBe('detached');
    expect(byId('no-remote')?.remotes).toEqual([]);
    expect(byId('unborn')?.head.sha).toBeNull();
    expect(byId('diverged')?.ahead).toBeGreaterThan(0);
    expect(byId('diverged')?.behind).toBeGreaterThan(0);
    for (const generated of cases) {
      expect(generated.value.setupSteps.length).toBeGreaterThan(0);
      if (generated.value.head.sha) expect(generated.value.head.sha).toMatch(/^[0-9a-f]{40}$/);
    }
    expect(generateGitCases({ seed: 1735 })).toEqual(cases);
  });

  test('concurrency crosses scenario x actors x timing plus random interleavings', () => {
    const cases = generateConcurrencyCases({ seed: 1735 });
    const systematic = cases.filter((c) => c.classId !== 'random');
    // 9 scenarios x actor counts [2,3] x 3 timings.
    expect(systematic).toHaveLength(9 * 2 * 3);
    for (const cls of CONCURRENCY_CLASSES) {
      expect(cases.some((c) => c.classId === cls.id)).toBe(true);
    }
    for (const generated of cases) {
      expect(generated.value.ops).toHaveLength(generated.value.actorCount);
      expect(generated.value.invariant.length).toBeGreaterThan(0);
      if (generated.value.timing === 'simultaneous') {
        expect(generated.value.ops.every((op) => op.delayMs === 0)).toBe(true);
      }
    }
    expect(() => generateConcurrencyCases({ actorCounts: [1] })).toThrow(RangeError);
  });

  test('manifest totals match the generated lists', () => {
    const data = generateExplorerData({ seed: 1735, settingsSchema: schema });
    const sum = Object.values(data.manifest.byDomain).reduce((s, n) => s + n, 0);
    expect(data.manifest.total).toBe(sum);
    expect(data.manifest.byDomain.settingsPairwise).toBe(data.settingsPairwise.length);
    expect(data.manifest.declaredClasses.text).toEqual(TEXT_CLASSES.map((c) => c.id));
    // No settings schema => settings domains empty, never silently partial.
    const bare = generateExplorerData({ seed: 1735 });
    expect(bare.settingsOneAtATime).toEqual([]);
    expect(bare.settingsPairwise).toEqual([]);
  }, 30_000);
});
