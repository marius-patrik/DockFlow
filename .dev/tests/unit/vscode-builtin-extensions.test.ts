import { describe, expect, test } from 'bun:test';
import {
  auditBuiltinCoverage,
  listBuiltinExtensions,
  planBuiltinExtensionAction,
  planBuiltinExtensionsSurface,
  queryBuiltinExtensions,
  REQUIRED_BUILTIN_CATEGORIES,
  resolveBuiltinsForLanguage,
  resolveDisabledBuiltins,
  validateBuiltinCatalogue,
} from '../../../packages/client/src/lib/vscode-builtin-extensions';

describe('VS Code built-in extensions set (PLAN row 49)', () => {
  test('shipped catalogue audits clean and covers every §14 category', () => {
    expect(validateBuiltinCatalogue()).toEqual([]);
    const coverage = auditBuiltinCoverage(['typescript', 'json', 'markdown', 'rust']);
    expect(coverage.missingCategories).toEqual([]);
    expect(coverage.missingLanguages).toEqual([]);
    expect(coverage.total).toBe(listBuiltinExtensions().length);
    for (const category of REQUIRED_BUILTIN_CATEGORIES) {
      expect(coverage.categories[category]).toBeGreaterThan(0);
    }
    // Named §14 equivalents are present by id.
    const ids = new Set(listBuiltinExtensions().map((entry) => entry.id));
    for (const id of [
      'vscode.git',
      'vscode.markdown-language-features',
      'vscode.json-language-features',
      'vscode.typescript-basics',
      'vscode.theme-defaults',
      'ms-vscode.js-debug',
    ]) {
      expect(ids.has(id)).toBe(true);
    }
  });

  test('catalogue audit names duplicates, foreign publishers and gaps', () => {
    const [first] = listBuiltinExtensions();
    if (!first) throw new Error('empty catalogue');
    const issues = validateBuiltinCatalogue([
      first,
      first,
      { ...first, id: 'acme.tools' },
      { ...first, id: 'not-an-id' },
      {
        id: 'vscode.empty-basics',
        displayName: 'Empty',
        category: 'language-basics',
        description: '',
        languages: [],
        contributes: ['grammars'],
        canDisable: true,
        defaultEnabled: true,
      },
    ]);
    const codes = issues.map((issue) => issue.code);
    expect(codes).toContain('duplicate-extension-id');
    expect(codes).toContain('non-builtin-publisher');
    expect(codes).toContain('invalid-extension-id');
    expect(codes).toContain('language-basics-without-language');
    expect(codes).toContain('missing-category');
  });

  test('@builtin query filters by category, language, text and state', () => {
    const git = queryBuiltinExtensions({ text: '@builtin', category: 'git' });
    expect(git.issues).toEqual([]);
    expect(git.rows.map((row) => row.id)).toContain('vscode.git');
    expect(git.rows.every((row) => row.badge === 'Built-in' && row.canUninstall === false)).toBe(
      true,
    );

    const json = queryBuiltinExtensions({ language: 'json' });
    expect(json.rows.map((row) => row.id)).toContain('vscode.json-language-features');

    const disabled = queryBuiltinExtensions({
      state: 'disabled',
      disabledIds: ['vscode.git', 'vscode.git'],
    });
    expect(disabled.rows.map((row) => row.id)).toEqual(['vscode.git']);
    expect(disabled.issues.map((issue) => issue.code)).toEqual(['duplicate-disabled-id']);
  });

  test('persisted disabled ids resolve fail-closed by name', () => {
    const resolved = resolveDisabledBuiltins(['vscode.git', 'acme.tools', 'vscode.theme-defaults']);
    expect(resolved.disabled).toEqual(['vscode.git']);
    expect(resolved.issues.map((issue) => issue.code)).toEqual([
      'unknown-builtin-id',
      'not-disableable',
    ]);
  });

  test('language resolution splits basics from feature providers', () => {
    const ts = resolveBuiltinsForLanguage('typescript');
    expect(ts.basics.map((row) => row.id)).toEqual(['vscode.typescript-basics']);
    expect(ts.features.map((row) => row.id)).toContain('vscode.typescript-language-features');

    const json = resolveBuiltinsForLanguage('json');
    expect(json.basics.map((row) => row.id)).toEqual(['vscode.json']);
    expect(json.features.map((row) => row.id)).toContain('vscode.json-language-features');

    const markdown = resolveBuiltinsForLanguage('markdown', ['vscode.markdown-math']);
    expect(markdown.basics.map((row) => row.id)).toEqual(['vscode.markdown-basics']);
    expect(markdown.features.find((row) => row.id === 'vscode.markdown-math')?.state).toBe(
      'disabled',
    );
  });

  test('actions: disable/enable plan the next set, uninstall/update refused by name', () => {
    const disable = planBuiltinExtensionAction('vscode.git', 'disable', []);
    expect(disable).toEqual({ ok: true, disabledIds: ['vscode.git'], issues: [] });

    const enable = planBuiltinExtensionAction('vscode.git', 'enable', disable.disabledIds);
    expect(enable).toEqual({ ok: true, disabledIds: [], issues: [] });

    const uninstall = planBuiltinExtensionAction('vscode.git', 'uninstall', []);
    expect(uninstall.ok).toBe(false);
    expect(uninstall.issues[0]?.code).toBe('builtin-not-uninstallable');

    const update = planBuiltinExtensionAction('vscode.git', 'update', []);
    expect(update.ok).toBe(false);
    expect(update.issues[0]?.code).toBe('builtin-updates-with-product');

    const foundational = planBuiltinExtensionAction('vscode.theme-defaults', 'disable', []);
    expect(foundational.ok).toBe(false);
    expect(foundational.issues[0]?.code).toBe('not-disableable');

    const unknown = planBuiltinExtensionAction('acme.tools', 'disable', []);
    expect(unknown.ok).toBe(false);
    expect(unknown.issues[0]?.code).toBe('unknown-builtin-id');
  });

  test('surface plan aggregates rows, coverage, action plans and issues', () => {
    const plan = planBuiltinExtensionsSurface({
      query: { category: 'debug-adapters', disabledIds: ['vscode.debug-auto-launch'] },
      actions: [{ id: 'ms-vscode.js-debug', action: 'uninstall' }],
      requiredLanguages: ['cobol'],
    });
    expect(plan.rows.map((row) => row.id)).toContain('ms-vscode.js-debug');
    expect(plan.rows.find((row) => row.id === 'vscode.debug-auto-launch')?.state).toBe('disabled');
    expect(plan.coverage.missingLanguages).toEqual(['cobol']);
    expect(plan.actionPlans[0]?.ok).toBe(false);
    expect(plan.issues).toEqual([]);
  });

  test('list returns defensive copies', () => {
    const [first] = listBuiltinExtensions();
    if (!first) throw new Error('empty catalogue');
    first.languages.push('cobol');
    expect(auditBuiltinCoverage(['cobol']).missingLanguages).toEqual(['cobol']);
  });
});
