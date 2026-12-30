import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Standing-rules gates (PLAN row 2, whole-row audit 2026-12-30):
 * the mechanical classes in .agents/AGENTS.md that had a rule but
 * no mechanism. Each test is a general scanner over the tree
 * asserting the exact conforming set — stack manifest, import
 * form, structural placement, single-probe/single-input rules,
 * shell-spacing token ownership, and the frozen acceptance
 * hash pin. Semantic rules (positive-only docs, polish, parity
 * verification, placement judgement) stay judgement per AGENTS.md
 * gate philosophy and are deliberately not pinned here.
 */

const root = path.resolve(import.meta.dir, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

interface Manifest {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

function manifests(): { file: string; deps: Record<string, string> }[] {
  const files = globSync('{package.json,packages/*/package.json,apps/*/package.json}', {
    cwd: root,
  }).sort();
  return files.map((file) => {
    const manifest = JSON.parse(read(file)) as Manifest;
    return {
      file,
      deps: {
        ...manifest.dependencies,
        ...manifest.devDependencies,
        ...manifest.peerDependencies,
      },
    };
  });
}

function sourceFiles(): string[] {
  return globSync('packages/{client,server,lib}/src/**/*.{ts,tsx}', { cwd: root }).sort();
}

describe('standing rules: stack manifest', () => {
  test('native shell is Tauri and the database is plain PostgreSQL', () => {
    const offenders = manifests()
      .flatMap(({ file, deps }) =>
        Object.keys(deps)
          .filter((name) => name === 'electron' || name.includes('supabase'))
          .map((name) => `${file}: ${name}`),
      )
      .sort();
    expect(offenders).toEqual([]);
  });

  test('every React declaration is React 19', () => {
    const react = manifests()
      .filter(({ deps }) => deps.react)
      .map(({ file, deps }) => `${file}: ${deps.react}`)
      .sort();
    expect(react.length).toBeGreaterThan(0);
    expect(react.filter((entry) => !/: \^?19\./.test(entry))).toEqual([]);
  });

  test('cordis is exact-pinned in packages/lib only', () => {
    const cordis = manifests()
      .filter(({ deps }) => deps.cordis)
      .map(({ file, deps }) => `${file}: ${deps.cordis}`);
    expect(cordis).toEqual(['packages/lib/package.json: 4.0.0-rc.16']);
  });

  test('bun workspaces use the isolated linker', () => {
    const linker = read('bunfig.toml')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('linker'));
    expect(linker).toEqual(['linker = "isolated"']);
  });
});

describe('standing rules: import form', () => {
  test('relative code imports stay inside their own package', () => {
    // Data imports (profile/settings YAML, root package.json for the
    // version) are not cross-package code imports and stay relative.
    const offenders: string[] = [];
    for (const file of sourceFiles()) {
      const pkg = file.split('/').slice(0, 2).join('/');
      for (const match of read(file).matchAll(/(?:from\s+|import\s*\(\s*)['"](\.[^'"]+)['"]/g)) {
        if (/\.(yaml|yml|json|css|md|txt|svg|png)$/.test(match[1] ?? '')) continue;
        const resolved = path.posix.normalize(
          path.posix.join(path.posix.dirname(file), match[1] ?? ''),
        );
        if (!resolved.startsWith(`${pkg}/`)) offenders.push(`${file} -> ${match[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  test('cordis and simple-icons are imported only through their facades', () => {
    const offenders = sourceFiles().filter((file) => {
      const text = read(file);
      const cordisOutsideLib =
        !file.startsWith('packages/lib/') && /from\s+['"]cordis['"]/.test(text);
      const simpleIconsBarrel = /from\s+['"]simple-icons['"]/.test(text);
      return cordisOutsideLib || simpleIconsBarrel;
    });
    expect(offenders).toEqual([]);
  });
});

describe('standing rules: structural placement', () => {
  test('there is no contracts directory and no AGENTS.md in data folders', () => {
    const contracts = globSync('{packages,apps,.agents,.dev}/**/contracts', {
      cwd: root,
    }).sort();
    const dataAgents = globSync('.data/**/AGENTS.md', { cwd: root }).sort();
    expect({ contracts, dataAgents }).toEqual({ contracts: [], dataAgents: [] });
  });
});

describe('standing rules: single probe, single wrapper, single colour input', () => {
  test('detectShellKind is the only Tauri probe', () => {
    const probes = sourceFiles().filter((file) => read(file).includes('__TAURI'));
    expect(probes).toEqual(['packages/client/src/lib/detect-shell-kind.ts']);
  });

  test('context menus register providers, never per-component wrappers', () => {
    const offenders = sourceFiles().filter((file) => /<ContextMenu[\s>]/.test(read(file)));
    expect(offenders).toEqual([]);
  });

  test('react-colorful is the one colour input', () => {
    const offenders = sourceFiles().filter(
      (file) => file.endsWith('.tsx') && read(file).includes('type="color"'),
    );
    expect(offenders).toEqual([]);
  });
});

describe('standing rules: shell spacing token ownership', () => {
  test('--shell-spacing is defined once and --tab-spacing is its 1.5x multiple', () => {
    const shell = [...read('packages/client/src/index.css').matchAll(/--shell-spacing\s*:/g)];
    const tab = [
      ...read('packages/client/src/theme-defaults.generated.css').matchAll(
        /--tab-spacing\s*:\s*([^;]+);/g,
      ),
    ].map((match) => (match[1] ?? '').trim());
    expect({ shellDefinitions: shell.length, tab }).toEqual({
      shellDefinitions: 1,
      tab: ['calc(var(--shell-spacing) * 1.5)'],
    });
  });
});

describe('standing rules: frozen acceptance hash pin', () => {
  test('every acceptance test matches its manifest.yaml sha256', () => {
    const manifest = read('.dev/tests/acceptance/manifest.yaml');
    const pinned = new Map<string, string>();
    for (const match of manifest.matchAll(/^\s+([\w.-]+\.test\.ts):\s*([0-9a-f]{64})\s*$/gm)) {
      if (match[1] && match[2]) pinned.set(match[1], match[2]);
    }
    const files = globSync('.dev/tests/acceptance/*.test.ts', { cwd: root })
      .map((file) => path.basename(file))
      .sort();
    expect([...pinned.keys()].sort()).toEqual(files);
    const actual = files.map((file) => ({
      file,
      sha256: createHash('sha256')
        .update(readFileSync(path.join(root, '.dev/tests/acceptance', file)))
        .digest('hex'),
    }));
    expect(actual).toEqual(files.map((file) => ({ file, sha256: pinned.get(file) ?? '' })));
  });
});
