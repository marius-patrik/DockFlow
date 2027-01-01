/**
 * Settings equivalence generation from the settings schema (#1735).
 *
 * Structural input: anything shaped like the canonical schema
 * (settings.yaml sections/fields, `@dockflow/lib/settings-schema`)
 * works, so the registry unit can feed the live schema without this
 * module importing client code. An unknown field type throws: an
 * unregistered type is a finding, never a silent skip.
 *
 * Coverage promised per field:
 * - select: every option value, plus one invalid value
 * - multiselect: empty, every singleton, all options, duplicates, invalid
 * - boolean: both values, plus an invalid typed value
 * - number/slider: min, max, default, midpoint, just below min, just
 *   above max, invalid typed (derived bounds when min/max are absent)
 * - string-like (text/textarea/password/font/color/wallpaper/date):
 *   the free-text equivalence classes, adapted per type
 *
 * Cases: one-at-a-time (baseline defaults + one field changed) and
 * pairwise same-surface (every unordered pair of fields in one section
 * changed together exactly once, values rotating deterministically
 * through each field's non-default classes).
 */

import * as fc from 'fast-check';
import { normalizeSeed, stableStringify } from './generate-seed';
import { generateTextCases, type TextKind } from './generate-text';
import type { Expectation, GeneratedCase } from './generate-types';

export interface ExplorerSettingOption {
  value: string;
  label?: string | undefined;
}

export interface ExplorerSettingField {
  key: string;
  type: string;
  default?: unknown;
  // | undefined: the canonical SettingField declares these so
  // (exactOptionalPropertyTypes), and this structural input must
  // accept the live schema as-is.
  options?: readonly ExplorerSettingOption[] | undefined;
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  placeholder?: string | undefined;
  required?: boolean | undefined;
}

export interface ExplorerSettingSection {
  id: string;
  fields: readonly ExplorerSettingField[];
}

export interface ExplorerSettingsSchema {
  sections: readonly ExplorerSettingSection[];
}

/** One equivalence-class value for one field. */
export interface SettingValueClass {
  classId: string;
  value: unknown;
  expectation: Expectation;
}

/** A settings case: overrides to apply on top of schema defaults. */
export interface SettingsCaseValue {
  /** Section id the changed field(s) live on ("surface"). */
  surface: string;
  overrides: Record<string, unknown>;
  /** Fields changed by this case, in schema order. */
  fieldKeys: string[];
}

const STRING_KINDS: Record<string, TextKind> = {
  text: 'plain',
  textarea: 'plain',
  password: 'password',
  font: 'identifier',
  color: 'color',
  wallpaper: 'path',
  date: 'date',
};

function invalidOptionValue(field: ExplorerSettingField): string {
  const taken = new Set((field.options ?? []).map((o) => o.value));
  let candidate = '__explorer_invalid__';
  while (taken.has(candidate)) candidate += '_';
  return candidate;
}

function numericClasses(field: ExplorerSettingField): SettingValueClass[] {
  const fallback = typeof field.default === 'number' ? field.default : 0;
  const min = field.min ?? Math.min(0, fallback);
  const max = field.max ?? Math.max(100, fallback);
  const step = field.step && field.step > 0 ? field.step : 1;
  const mid = min + (max - min) / 2;
  return [
    { classId: 'numeric-min', value: min, expectation: 'boundary' },
    { classId: 'numeric-max', value: max, expectation: 'boundary' },
    { classId: 'numeric-default', value: fallback, expectation: 'valid' },
    { classId: 'numeric-midpoint', value: mid, expectation: 'valid' },
    { classId: 'numeric-below-min', value: min - step, expectation: 'invalid' },
    { classId: 'numeric-above-max', value: max + step, expectation: 'invalid' },
    { classId: 'invalid-typed', value: '12a', expectation: 'invalid' },
  ];
}

const stringClassCache = new Map<string, SettingValueClass[]>();

function stringClasses(field: ExplorerSettingField): SettingValueClass[] {
  const cached = stringClassCache.get(field.type);
  if (cached) return cached;
  const kind = STRING_KINDS[field.type] as TextKind;
  // Class representatives only; random text is the text domain's job.
  const classes = generateTextCases({ kind, randomCount: 0 }).map((c) => ({
    classId: `string-${c.classId}`,
    value: c.value,
    expectation: c.expectation,
  }));
  stringClassCache.set(field.type, classes);
  return classes;
}

/** Every equivalence-class value for one field. Throws on unknown type. */
export function settingValueClasses(field: ExplorerSettingField): SettingValueClass[] {
  switch (field.type) {
    case 'boolean':
      return [
        { classId: 'boolean-true', value: true, expectation: 'valid' },
        { classId: 'boolean-false', value: false, expectation: 'valid' },
        { classId: 'invalid-typed', value: 'true', expectation: 'invalid' },
      ];
    case 'select': {
      const options = field.options ?? [];
      if (options.length === 0) throw new Error(`select field ${field.key} has no options`);
      return [
        ...options.map((o) => ({
          classId: `enum:${o.value}`,
          value: o.value,
          expectation: 'valid' as Expectation,
        })),
        { classId: 'invalid-typed', value: invalidOptionValue(field), expectation: 'invalid' },
      ];
    }
    case 'multiselect': {
      const values = (field.options ?? []).map((o) => o.value);
      if (values.length === 0) throw new Error(`multiselect field ${field.key} has no options`);
      return [
        { classId: 'multiselect-empty', value: [], expectation: 'boundary' },
        ...values.map((v) => ({
          classId: `enum:${v}`,
          value: [v],
          expectation: 'valid' as Expectation,
        })),
        { classId: 'multiselect-all', value: [...values], expectation: 'boundary' },
        {
          classId: 'multiselect-duplicate',
          value: [values[0], values[0]],
          expectation: 'invalid',
        },
        {
          classId: 'invalid-typed',
          value: [invalidOptionValue(field)],
          expectation: 'invalid',
        },
      ];
    }
    case 'number':
    case 'slider':
      return numericClasses(field);
    default:
      if (field.type in STRING_KINDS) return stringClasses(field);
      throw new Error(`unknown settings field type "${field.type}" for ${field.key}`);
  }
}

/** Schema defaults as a flat values record (the baseline case). */
export function settingsDefaults(schema: ExplorerSettingsSchema): Record<string, unknown> {
  const defaults: Record<string, unknown> = {};
  for (const section of schema.sections) {
    for (const field of section.fields) defaults[field.key] = field.default;
  }
  return defaults;
}

function makeSettingsCase(
  index: number,
  classId: string,
  seed: number,
  expectation: Expectation,
  value: SettingsCaseValue,
): GeneratedCase<SettingsCaseValue> {
  return {
    id: `settings:${classId}:${index}`,
    domain: 'settings',
    classId,
    index,
    seed,
    expectation,
    value,
  };
}

/**
 * Baseline (all defaults) plus one case per field per equivalence
 * class, changing exactly that field.
 */
export function generateSettingsOneAtATime(
  schema: ExplorerSettingsSchema,
  options: { seed?: number | string } = {},
): GeneratedCase<SettingsCaseValue>[] {
  const seed = normalizeSeed(options.seed);
  const cases: GeneratedCase<SettingsCaseValue>[] = [
    makeSettingsCase(0, 'baseline', seed, 'valid', {
      surface: '*',
      overrides: {},
      fieldKeys: [],
    }),
  ];
  for (const section of schema.sections) {
    for (const field of section.fields) {
      for (const valueClass of settingValueClasses(field)) {
        cases.push(
          makeSettingsCase(cases.length, valueClass.classId, seed, valueClass.expectation, {
            surface: section.id,
            overrides: { [field.key]: valueClass.value },
            fieldKeys: [field.key],
          }),
        );
      }
    }
  }
  return cases;
}

/**
 * Every unordered pair of fields sharing a section, changed together
 * exactly once. Values rotate through each field's non-default valid/
 * boundary classes by pair index, so different pairs exercise
 * different value classes deterministically. This is field-pair
 * coverage; the full value domain of each field is covered
 * one-at-a-time above.
 */
export function generateSettingsPairwise(
  schema: ExplorerSettingsSchema,
  options: { seed?: number | string } = {},
): GeneratedCase<SettingsCaseValue>[] {
  const seed = normalizeSeed(options.seed);
  const cases: GeneratedCase<SettingsCaseValue>[] = [];
  for (const section of schema.sections) {
    const fields = section.fields;
    const pools = fields.map((field) => {
      const classes = settingValueClasses(field).filter(
        (c) =>
          c.expectation !== 'invalid' &&
          stableStringify(c.value) !== stableStringify(field.default),
      );
      return classes.length > 0 ? classes : settingValueClasses(field);
    });
    for (let i = 0; i < fields.length; i++) {
      for (let j = i + 1; j < fields.length; j++) {
        const a = fields[i] as ExplorerSettingField;
        const b = fields[j] as ExplorerSettingField;
        const poolA = pools[i] as SettingValueClass[];
        const poolB = pools[j] as SettingValueClass[];
        const pairIndex = cases.length;
        const valueA = poolA[pairIndex % poolA.length] as SettingValueClass;
        const valueB = poolB[(pairIndex + i + 1) % poolB.length] as SettingValueClass;
        cases.push(
          makeSettingsCase(cases.length, 'pairwise', seed, 'valid', {
            surface: section.id,
            overrides: { [a.key]: valueA.value, [b.key]: valueB.value },
            fieldKeys: [a.key, b.key],
          }),
        );
      }
    }
  }
  return cases;
}

/** fast-check arbitrary over one field's equivalence-class values. */
export function settingArbitrary(field: ExplorerSettingField): fc.Arbitrary<unknown> {
  return fc.constantFrom(...settingValueClasses(field).map((c) => c.value));
}

/** Field counts by type, for coverage manifests. Throws on unknown type. */
export function settingsFieldTypeCounts(schema: ExplorerSettingsSchema): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const section of schema.sections) {
    for (const field of section.fields) {
      settingValueClasses(field); // validates the type is known
      counts[field.type] = (counts[field.type] ?? 0) + 1;
    }
  }
  return counts;
}
