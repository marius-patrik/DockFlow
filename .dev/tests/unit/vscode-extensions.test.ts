import { describe, expect, test } from 'bun:test';
import {
  filterExtensions,
  parseExtensionId,
  parseExtensionsFile,
  parseExtensionsQuery,
  resolveRecommendations,
} from '../../../packages/client/src/lib/vscode-extensions';

describe('vscode extensions (PLAN row 49)', () => {
  test('parses and normalises extension ids, preserving pinned versions', () => {
    expect(parseExtensionId('ESLint.vscode-ESLint')).toEqual({
      id: 'eslint.vscode-eslint',
      publisher: 'eslint',
      name: 'vscode-eslint',
      version: undefined,
    });
    expect(parseExtensionId(' ms-python.python@2026.1.0 ')).toEqual({
      id: 'ms-python.python',
      publisher: 'ms-python',
      name: 'python',
      version: '2026.1.0',
    });
    expect(parseExtensionId('no-dot')).toBeUndefined();
    expect(parseExtensionId('a.b.c')).toBeUndefined();
    expect(parseExtensionId('-bad.name')).toBeUndefined();
    expect(parseExtensionId('pub.name@latest')).toBeUndefined();
    expect(parseExtensionId(42)).toBeUndefined();
  });

  test('parses a valid extensions.json without issues', () => {
    const { file, issues } = parseExtensionsFile({
      recommendations: ['dbaeumer.vscode-eslint', 'esbenp.prettier-vscode@11.0.0'],
      unwantedRecommendations: ['ms-vscode.vscode-typescript-next'],
    });
    expect(issues).toEqual([]);
    expect(file.recommendations.map((entry) => entry.id)).toEqual([
      'dbaeumer.vscode-eslint',
      'esbenp.prettier-vscode',
    ]);
    expect(file.recommendations[1]?.version).toBe('11.0.0');
    expect(file.unwantedRecommendations.map((entry) => entry.id)).toEqual([
      'ms-vscode.vscode-typescript-next',
    ]);
  });

  test('names invalid, duplicate, conflicting and unknown entries; unwanted wins', () => {
    const { file, issues } = parseExtensionsFile({
      recommendations: ['Good.One', 'good.one', 'not an id', 'both.sides'],
      unwantedRecommendations: ['Both.Sides'],
      surprise: true,
    });
    expect(issues.map((issue) => issue.code).sort()).toEqual([
      'conflicting-id',
      'duplicate-id',
      'invalid-id',
      'unknown-key',
    ]);
    expect(file.recommendations.map((entry) => entry.id)).toEqual(['good.one']);
    expect(file.unwantedRecommendations.map((entry) => entry.id)).toEqual(['both.sides']);
  });

  test('non-object payload is a named issue, not a crash', () => {
    const { file, issues } = parseExtensionsFile(['dbaeumer.vscode-eslint']);
    expect(issues.map((issue) => issue.code)).toEqual(['not-an-object']);
    expect(file).toEqual({ recommendations: [], unwantedRecommendations: [] });
  });

  test('resolves toInstall / satisfied / mismatch / unwantedInstalled', () => {
    const { file } = parseExtensionsFile({
      recommendations: ['a.one', 'b.two@1.2.3', 'c.three@2.0.0', 'd.four'],
      unwantedRecommendations: ['e.five', 'f.six'],
    });
    const resolution = resolveRecommendations(file, [
      'B.Two@1.2.3',
      { id: 'c.three', version: '1.9.0' },
      'd.four',
      'e.five@0.1.0',
    ]);
    expect(resolution.toInstall.map((entry) => entry.id)).toEqual(['a.one']);
    expect(resolution.satisfied.map((entry) => entry.id)).toEqual(['b.two', 'd.four']);
    expect(resolution.versionMismatch).toEqual([
      {
        recommended: { id: 'c.three', publisher: 'c', name: 'three', version: '2.0.0' },
        installedVersion: '1.9.0',
      },
    ]);
    expect(resolution.unwantedInstalled.map((entry) => entry.id)).toEqual(['e.five']);
    expect(resolution.suppressed).toEqual([]);
  });

  test('ignoreRecommendations suppresses offers but keeps the record', () => {
    const { file } = parseExtensionsFile({ recommendations: ['a.one', 'b.two'] });
    const resolution = resolveRecommendations(file, ['b.two'], {
      ignoreRecommendations: true,
    });
    expect(resolution.toInstall).toEqual([]);
    expect(resolution.suppressed.map((entry) => entry.id)).toEqual(['a.one']);
    expect(resolution.satisfied.map((entry) => entry.id)).toEqual(['b.two']);
  });

  test('parses Extensions view filters, category, sort and free text', () => {
    const { query, issues } = parseExtensionsQuery(
      '@installed @category:"Programming Languages" @sort:installs python lint',
    );
    expect(issues).toEqual([]);
    expect(query.installed).toBe(true);
    expect(query.category).toBe('programming languages');
    expect(query.sort).toBe('installs');
    expect(query.text).toBe('python lint');
  });

  test('unknown filters and sort keys are named issues, rest still parses', () => {
    const { query, issues } = parseExtensionsQuery('@bogus @sort:size @updates');
    expect(issues.map((issue) => issue.code)).toEqual(['unknown-filter', 'invalid-sort']);
    expect(query.updates).toBe(true);
    expect(query.sort).toBe('relevance');
  });

  test('filters and sorts a catalogue by the parsed query', () => {
    const catalogue = [
      {
        id: 'a.one',
        displayName: 'Alpha Lint',
        categories: ['Linters'],
        installed: true,
        enabled: true,
        updateAvailable: true,
        installs: 10,
        rating: 4.5,
      },
      {
        id: 'b.two',
        displayName: 'Beta Lint',
        categories: ['Linters'],
        installed: true,
        enabled: false,
        installs: 99,
        rating: 3,
      },
      {
        id: 'c.three',
        displayName: 'Gamma Theme',
        categories: ['Themes'],
        builtin: true,
        recommended: true,
        installs: 50,
        rating: 5,
      },
    ];
    const ids = (raw: string) =>
      filterExtensions(catalogue, parseExtensionsQuery(raw).query).map((entry) => entry.id);
    expect(ids('@installed')).toEqual(['a.one', 'b.two']);
    expect(ids('@disabled')).toEqual(['b.two']);
    expect(ids('@enabled')).toEqual(['a.one']);
    expect(ids('@updates')).toEqual(['a.one']);
    expect(ids('@builtin @recommended')).toEqual(['c.three']);
    expect(ids('@category:linters @sort:installs')).toEqual(['b.two', 'a.one']);
    expect(ids('@sort:rating')).toEqual(['c.three', 'a.one', 'b.two']);
    expect(ids('lint')).toEqual(['a.one', 'b.two']);
    expect(ids('@installed gamma')).toEqual([]);
  });
});
