/**
 * Explorer data generation entry point (#1735, unit 3/4).
 *
 * Deterministic, seeded, schema-driven generation for the exhaustive
 * client explorer: free-text equivalence classes, settings
 * one-at-a-time + pairwise same-surface, file classes per extension
 * category, git state descriptors, and concurrency variants. Every
 * list replays exactly from its recorded seed; `generateExplorerData`
 * bundles all domains with a coverage manifest and fingerprint the
 * explorer core can put in its frontier certificate.
 */

import {
  CONCURRENCY_CLASSES,
  type ConcurrencyCaseValue,
  generateConcurrencyCases,
} from './generate-concurrency';
import {
  FILE_CLASSES,
  type FileCaseValue,
  type FileCategory,
  generateFileCases,
} from './generate-files';
import { GIT_CLASSES, type GitCaseValue, generateGitCases } from './generate-git';
import { fingerprint, seedRecord } from './generate-seed';
import {
  type ExplorerSettingsSchema,
  generateSettingsOneAtATime,
  generateSettingsPairwise,
  type SettingsCaseValue,
  settingsFieldTypeCounts,
} from './generate-settings';
import { generateTextCases, TEXT_CLASSES, type TextKind } from './generate-text';
import { countByClass, type GeneratedCase, type SeedRecord } from './generate-types';

export * from './generate-concurrency';
export * from './generate-files';
export * from './generate-git';
export * from './generate-seed';
export * from './generate-settings';
export * from './generate-text';
export * from './generate-types';

export interface ExplorerDataOptions {
  seed?: number | string;
  /** Live settings schema; omit to skip the settings domains. */
  settingsSchema?: ExplorerSettingsSchema;
  /** Text kinds to generate; default every kind once. */
  textKinds?: readonly TextKind[];
  textMaxLength?: number;
  fileCategories?: readonly FileCategory[];
  allFileExtensions?: boolean;
}

export interface ExplorerData {
  seed: SeedRecord;
  text: GeneratedCase<string>[];
  settingsOneAtATime: GeneratedCase<SettingsCaseValue>[];
  settingsPairwise: GeneratedCase<SettingsCaseValue>[];
  files: GeneratedCase<FileCaseValue>[];
  git: GeneratedCase<GitCaseValue>[];
  concurrency: GeneratedCase<ConcurrencyCaseValue>[];
  manifest: {
    /** Total cases across all domains. */
    total: number;
    /** Case counts per domain. */
    byDomain: Record<string, number>;
    /** Case counts per equivalence class, per domain. */
    byClass: Record<string, Record<string, number>>;
    /** Settings field counts by type (empty without a schema). */
    settingsFieldTypes: Record<string, number>;
    /** Declared equivalence classes per domain (coverage promise). */
    declaredClasses: Record<string, string[]>;
    /** Fingerprint of all case descriptors; replay must reproduce it. */
    fingerprint: string;
  };
}

const ALL_TEXT_KINDS: readonly TextKind[] = [
  'plain',
  'path',
  'number',
  'email',
  'url',
  'identifier',
  'date',
  'color',
  'password',
];

/** Generate every domain from one recorded seed. Pure and synchronous. */
export function generateExplorerData(options: ExplorerDataOptions = {}): ExplorerData {
  const seed = seedRecord(options.seed, 'explorer-data');
  const text = (options.textKinds ?? ALL_TEXT_KINDS).flatMap((kind) =>
    generateTextCases({
      seed: seed.seed,
      kind,
      ...(options.textMaxLength !== undefined ? { maxLength: options.textMaxLength } : {}),
    }),
  );
  const settingsOneAtATime = options.settingsSchema
    ? generateSettingsOneAtATime(options.settingsSchema, { seed: seed.seed })
    : [];
  const settingsPairwise = options.settingsSchema
    ? generateSettingsPairwise(options.settingsSchema, { seed: seed.seed })
    : [];
  const files = generateFileCases({
    seed: seed.seed,
    ...(options.fileCategories ? { categories: options.fileCategories } : {}),
    ...(options.allFileExtensions ? { allExtensions: true } : {}),
  });
  const git = generateGitCases({ seed: seed.seed });
  const concurrency = generateConcurrencyCases({ seed: seed.seed });

  const byDomain = {
    text: text.length,
    settingsOneAtATime: settingsOneAtATime.length,
    settingsPairwise: settingsPairwise.length,
    files: files.length,
    git: git.length,
    concurrency: concurrency.length,
  };
  return {
    seed,
    text,
    settingsOneAtATime,
    settingsPairwise,
    files,
    git,
    concurrency,
    manifest: {
      total: Object.values(byDomain).reduce((sum, n) => sum + n, 0),
      byDomain,
      byClass: {
        text: countByClass(text),
        settingsOneAtATime: countByClass(settingsOneAtATime),
        settingsPairwise: countByClass(settingsPairwise),
        files: countByClass(files),
        git: countByClass(git),
        concurrency: countByClass(concurrency),
      },
      settingsFieldTypes: options.settingsSchema
        ? settingsFieldTypeCounts(options.settingsSchema)
        : {},
      declaredClasses: {
        text: TEXT_CLASSES.map((c) => c.id),
        files: FILE_CLASSES.map((c) => c.id),
        git: GIT_CLASSES.map((c) => c.id),
        concurrency: CONCURRENCY_CLASSES.map((c) => c.id),
      },
      fingerprint: fingerprint({
        text,
        settingsOneAtATime,
        settingsPairwise,
        files,
        git,
        concurrency,
      }),
    },
  };
}
