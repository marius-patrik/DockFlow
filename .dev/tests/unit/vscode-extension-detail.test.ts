import { describe, expect, test } from 'bun:test';
import {
  buildExtensionDetailPage,
  compareDetailVersions,
  normaliseDetailExtensionId,
  parseDetailVersion,
} from '@/lib/vscode-extension-detail';

const FULL = {
  id: 'MS-Python.Python',
  displayName: 'Python',
  description: '  Python language support  ',
  version: '2026.2.0',
  categories: ['Programming Languages', 'Debuggers', 'programming languages'],
  keywords: ['python', 'Python', 'linting'],
  license: 'MIT',
  repository: 'https://github.com/microsoft/vscode-python',
  homepage: 'https://www.python.org',
  readme: '# Python\n',
  changelog: '## 2026.2.0\n',
  extensionDependencies: ['ms-python.vscode-pylance', 'ms-toolsai.jupyter'],
  extensionPack: ['ms-python.debugpy'],
  contributes: {
    commands: ['python.run', 'python.debug'],
    languages: ['python'],
    configuration: ['python.defaultInterpreterPath'],
  },
  configurationKeys: ['python.testing.enabled', 'python.defaultInterpreterPath'],
  versions: [
    { version: '2026.1.0', publishedAt: '2026-01-15' },
    { version: '2026.2.0' },
    { version: '2026.3.0-beta.1' },
  ],
  rating: 4.5,
  installCount: 1200000,
  installed: { version: '2026.1.0', enabled: true },
  installedIds: ['ms-python.vscode-pylance', 'ms-python.debugpy'],
};

describe('vscode extension detail header', () => {
  test('normalises the id and builds the header model', () => {
    const page = buildExtensionDetailPage(FULL);
    expect(page.issues).toEqual([]);
    expect(page.id).toBe('ms-python.python');
    expect(page.publisher).toBe('ms-python');
    expect(page.name).toBe('python');
    expect(page.displayName).toBe('Python');
    expect(page.description).toBe('Python language support');
    // Installed version wins over the manifest/latest version.
    expect(page.version).toBe('2026.1.0');
    expect(page.versionLabel).toBe('v2026.1.0');
    expect(page.categories).toEqual(['Programming Languages', 'Debuggers']);
    expect(page.keywords).toEqual(['python', 'linting']);
    expect(page.license).toBe('MIT');
    expect(page.links).toEqual([
      { label: 'Repository', url: 'https://github.com/microsoft/vscode-python' },
      { label: 'Homepage', url: 'https://www.python.org' },
    ]);
    expect(page.rating).toBe(4.5);
    expect(page.installCount).toBe(1200000);
  });

  test('falls back to the name part and drops malformed header values by name', () => {
    const page = buildExtensionDetailPage({
      id: 'not-an-id',
      repository: 'git@github.com:example/repo.git',
      rating: 7,
      installCount: -3,
    });
    expect(page.id).toBeUndefined();
    expect(page.displayName).toBe('not-an-id');
    expect(page.links).toEqual([]);
    expect(page.rating).toBeUndefined();
    expect(page.installCount).toBeUndefined();
    expect(page.issues.map((issue) => issue.code)).toEqual([
      'invalid-id',
      'invalid-link',
      'invalid-rating',
      'invalid-install-count',
    ]);
    expect(normaliseDetailExtensionId(' Publisher.Name ')).toBe('publisher.name');
    expect(normaliseDetailExtensionId('a.b.c')).toBeUndefined();
  });
});

describe('vscode extension detail tabs and contributions', () => {
  test('offers details, contributions, changelog and dependencies tabs', () => {
    const page = buildExtensionDetailPage(FULL);
    expect(page.tabs).toEqual(['details', 'contributions', 'changelog', 'dependencies']);
    expect(page.defaultTab).toBe('details');
    expect(page.hasReadme).toBe(true);
    expect(page.hasChangelog).toBe(true);
    expect(page.contributions).toEqual([
      { point: 'commands', count: 2, ids: ['python.debug', 'python.run'] },
      { point: 'configuration', count: 1, ids: ['python.defaultInterpreterPath'] },
      { point: 'languages', count: 1, ids: ['python'] },
    ]);
    expect(page.contributionTotal).toBe(4);
  });

  test('a bare extension only gets the details tab', () => {
    const page = buildExtensionDetailPage({ id: 'publisher.bare', readme: '   ' });
    expect(page.tabs).toEqual(['details']);
    expect(page.hasReadme).toBe(false);
    expect(page.hasChangelog).toBe(false);
    expect(page.contributionTotal).toBe(0);
    expect(page.dependencies).toEqual([]);
  });

  test('unknown contribution points and duplicates are named and dropped', () => {
    const page = buildExtensionDetailPage({
      id: 'publisher.ext',
      contributes: {
        commands: ['ext.run', 'ext.run'],
        madeUpPoint: ['ext.nope'],
      },
    });
    expect(page.contributions).toEqual([{ point: 'commands', count: 1, ids: ['ext.run'] }]);
    expect(page.issues.map((issue) => issue.code).sort()).toEqual([
      'duplicate-contribution',
      'unknown-contribution-point',
    ]);
  });
});

describe('vscode extension detail dependencies and settings link', () => {
  test('marks dependency and pack status against the installed set', () => {
    const page = buildExtensionDetailPage(FULL);
    expect(page.dependencies).toEqual([
      { id: 'ms-python.vscode-pylance', kind: 'dependency', status: 'installed' },
      { id: 'ms-toolsai.jupyter', kind: 'dependency', status: 'missing' },
      { id: 'ms-python.debugpy', kind: 'pack', status: 'installed' },
    ]);
  });

  test('status is unknown without an installed set; self/duplicate/bad ids named', () => {
    const page = buildExtensionDetailPage({
      id: 'publisher.ext',
      extensionDependencies: ['publisher.ext', 'other.dep', 'OTHER.DEP', 'bad'],
    });
    expect(page.dependencies).toEqual([{ id: 'other.dep', kind: 'dependency', status: 'unknown' }]);
    expect(page.issues.map((issue) => issue.code)).toEqual([
      'self-dependency',
      'duplicate-dependency',
      'invalid-dependency-id',
    ]);
  });

  test('settings link uses the @ext: query with sorted keys', () => {
    const page = buildExtensionDetailPage(FULL);
    expect(page.settings).toEqual({
      hasSettings: true,
      query: '@ext:ms-python.python',
      keys: ['python.defaultInterpreterPath', 'python.testing.enabled'],
    });
    const bare = buildExtensionDetailPage({ id: 'publisher.bare' });
    expect(bare.settings).toEqual({ hasSettings: false, keys: [] });
  });
});

describe('vscode extension detail actions', () => {
  test('installed and enabled offers disable, uninstall and switch version', () => {
    const page = buildExtensionDetailPage(FULL);
    const byKind = new Map(page.actions.map((action) => [action.kind, action]));
    expect(byKind.get('install')).toMatchObject({ available: false, reason: 'Already installed.' });
    expect(byKind.get('uninstall')).toEqual({ kind: 'uninstall', available: true });
    expect(byKind.get('disable')).toEqual({ kind: 'disable', available: true });
    expect(byKind.get('enable')?.available).toBe(false);
    expect(byKind.get('switch-version')).toEqual({ kind: 'switch-version', available: true });
  });

  test('not installed offers only install; disabled offers enable', () => {
    const fresh = buildExtensionDetailPage({
      id: 'publisher.ext',
      versions: [{ version: '1.0.0' }],
    });
    expect(fresh.actions.filter((action) => action.available).map((action) => action.kind)).toEqual(
      ['install'],
    );
    const disabled = buildExtensionDetailPage({
      id: 'publisher.ext',
      installed: { version: '1.0.0', enabled: false },
    });
    const byKind = new Map(disabled.actions.map((action) => [action.kind, action]));
    expect(byKind.get('enable')?.available).toBe(true);
    expect(byKind.get('disable')).toMatchObject({ available: false, reason: 'Already disabled.' });
    expect(byKind.get('switch-version')).toMatchObject({
      available: false,
      reason: 'No other versions available.',
    });
  });

  test('built-in extensions cannot be uninstalled or version-switched', () => {
    const page = buildExtensionDetailPage({
      id: 'vscode.git',
      versions: [{ version: '1.0.0' }, { version: '0.9.0' }],
      installed: { version: '1.0.0', builtin: true },
    });
    const byKind = new Map(page.actions.map((action) => [action.kind, action]));
    expect(byKind.get('uninstall')?.reason).toContain('Built-in');
    expect(byKind.get('switch-version')?.reason).toContain('Built-in');
    expect(byKind.get('disable')?.available).toBe(true);
  });
});

describe('vscode extension detail version picker', () => {
  test('sorts newest first, marks current/latest, prerelease inferred', () => {
    const page = buildExtensionDetailPage(FULL);
    expect(page.versionOptions).toEqual([
      {
        version: '2026.3.0-beta.1',
        prerelease: true,
        current: false,
        latest: true,
        selectable: true,
      },
      { version: '2026.2.0', prerelease: false, current: false, latest: false, selectable: true },
      {
        version: '2026.1.0',
        prerelease: false,
        publishedAt: '2026-01-15',
        current: true,
        latest: false,
        selectable: false,
      },
    ]);
  });

  test('malformed and duplicate versions are named and dropped', () => {
    const page = buildExtensionDetailPage({
      id: 'publisher.ext',
      versions: [{ version: '1.0' }, { version: '1.0.0' }, { version: '1.0.0' }],
    });
    expect(page.versionOptions.map((option) => option.version)).toEqual(['1.0.0']);
    expect(page.issues.map((issue) => issue.code)).toEqual([
      'invalid-version',
      'duplicate-version',
    ]);
  });

  test('semver precedence follows the spec ordering', () => {
    const ordered = [
      '1.0.0-alpha',
      '1.0.0-alpha.1',
      '1.0.0-alpha.beta',
      '1.0.0-beta',
      '1.0.0-beta.2',
      '1.0.0-beta.11',
      '1.0.0-rc.1',
      '1.0.0',
      '1.0.1',
      '2.0.0',
    ];
    const shuffled = [...ordered].reverse();
    expect(shuffled.sort(compareDetailVersions)).toEqual(ordered);
    expect(parseDetailVersion('1.2.3+build.5')?.core).toEqual([1, 2, 3]);
    expect(parseDetailVersion('1.2')).toBeUndefined();
    expect(parseDetailVersion('v1.2.3')).toBeUndefined();
  });
});
