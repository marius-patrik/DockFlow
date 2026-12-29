import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '@/lib/parse-yaml';
import { ARCHIVE_FILES, REQUIRED_ARCHIVE_PATHS } from '../../scripts/package-server';
import schemaYaml from '../../../settings.yaml';

const root = path.resolve(import.meta.dir, '../../..');

describe('settings schema has one canonical source (PLAN 36)', () => {
  test('settings.yaml parses with unique field keys; no settings.json duplicate', () => {
    const schema = parseYaml<{ sections: { fields: { key: string }[] }[] }>(schemaYaml);
    const keys = schema.sections.flatMap((section) => section.fields.map((field) => field.key));
    expect(new Set(keys).size).toBe(keys.length);
    // Keys added after the stale 408-key duplicate froze are present,
    // proving the YAML schema is the live one tests must read.
    expect(keys).toContain('appearance.colourVisionSafe');
    expect(keys).toContain('explorer.fileNesting.enabled');
    expect(existsSync(path.join(root, 'settings.json'))).toBe(false);
    expect(existsSync(path.join(root, 'settings.yaml'))).toBe(true);
  });

  test('server archive ships settings.yaml and never settings.json', () => {
    const destinations = ARCHIVE_FILES.map(([, to]) => to);
    expect(destinations).toContain('settings.yaml');
    expect(destinations).not.toContain('settings.json');
    expect(REQUIRED_ARCHIVE_PATHS).toContain('settings.yaml');
    expect(REQUIRED_ARCHIVE_PATHS).not.toContain('settings.json');
  });
});
