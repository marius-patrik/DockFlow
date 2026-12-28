import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

describe('type-aware lint gate (P0 row 29 spike)', () => {
  test('biome type-aware config enables noFloatingPromises as error', () => {
    const config = JSON.parse(readFileSync('biome.type-aware.json', 'utf8'));
    expect(config.extends).toEqual(['./biome.json']);
    expect(config.linter.rules.nursery.noFloatingPromises).toBe('error');
  });

  test('lint:type-aware script runs only the type-aware rule', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    expect(pkg.scripts['lint:type-aware']).toContain('biome.type-aware.json');
    expect(pkg.scripts['lint:type-aware']).toContain('noFloatingPromises');
  });

  test('the lint gate CI and verify run includes the type-aware rule', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    expect(pkg.scripts.lint).toContain('lint:type-aware');
  });
});
