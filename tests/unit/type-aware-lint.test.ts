import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

describe('type-aware lint gate', () => {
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

  test('CI Lint job and local verify both run the type-aware gate', () => {
    const ci = readFileSync('.github/workflows/ci.yml', 'utf8');
    const verify = readFileSync('scripts/verify.ts', 'utf8');
    expect(ci).toContain('run: bun run lint:type-aware');
    expect(verify).toContain("run('type-aware lint', ['bun', 'run', 'lint:type-aware'])");
  });
});
