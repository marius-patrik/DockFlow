import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  bunDepsCachePaths,
  dockerfileCopyLines,
  formatJsonLikeBiome,
  GENERATED_WORKSPACE_FILES,
  knipWorkspaces,
  parseWorkspaces,
  readWorkspaces,
  renderBunDepsAction,
  renderDockerfile,
  renderGeneratedWorkspaceFiles,
  renderKnipJson,
  typecheckShards,
  uncoveredTypecheckWorkspaces,
  validateExemptions,
  WORKSPACE_EXEMPTIONS,
  WORKSPACES,
  type WorkspaceExemption,
  type WorkspacePackageJson,
  workspaceRegistryProblems,
} from '../../scripts/workspace-registry';

// Workspace registry (issue #1730): membership is defined once in
// the root package.json and every surface derives from it through
// .dev/scripts/workspace-registry.ts. These tests prove the
// derivations on synthetic membership and pin the real tree's
// generated surfaces to the registry render.

const root = join(import.meta.dirname, '..', '..', '..');

describe('workspace registry canonical membership', () => {
  test('WORKSPACES is exactly the root package.json workspaces array', () => {
    const rootPackage = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
      workspaces: string[];
    };
    expect([...WORKSPACES]).toEqual(rootPackage.workspaces);
    expect(readWorkspaces(root)).toEqual(rootPackage.workspaces);
    expect(new Set(WORKSPACES).size).toBe(WORKSPACES.length);
  });

  test('parseWorkspaces rejects duplicate, empty and malformed membership', () => {
    expect(parseWorkspaces('{"workspaces":["packages/a","plugins/b"]}')).toEqual([
      'packages/a',
      'plugins/b',
    ]);
    expect(() => parseWorkspaces('{"workspaces":[]}')).toThrow('non-empty array');
    expect(() => parseWorkspaces('{"workspaces":["packages/a","packages/a"]}')).toThrow(
      'duplicate workspace "packages/a"',
    );
    expect(() => parseWorkspaces('{"workspaces":["./packages/a"]}')).toThrow(
      'invalid workspace entry',
    );
    expect(() => parseWorkspaces('{}')).toThrow('non-empty array');
  });
});

describe('workspace registry derived surfaces', () => {
  const synthetic = ['packages/alpha', 'packages/beta', 'plugins/gamma'];
  const exemptions: WorkspaceExemption[] = [
    { workspace: 'packages/beta', surface: 'bun-deps-cache', reason: 'no dependencies' },
  ];

  test('Dockerfile COPY lines derive in canonical order, honouring exemptions', () => {
    expect(dockerfileCopyLines(synthetic, exemptions)).toEqual([
      'COPY packages/alpha/package.json packages/alpha/package.json',
      'COPY packages/beta/package.json packages/beta/package.json',
      'COPY plugins/gamma/package.json plugins/gamma/package.json',
    ]);
    const dockerfile = [
      'FROM oven/bun:1.4.4',
      'COPY package.json bun.lock ./',
      'COPY packages/stale/package.json packages/stale/package.json',
      'RUN bun install --frozen-lockfile',
      '',
    ].join('\n');
    expect(renderDockerfile(dockerfile, synthetic, exemptions)).toBe(
      [
        'FROM oven/bun:1.4.4',
        'COPY package.json bun.lock ./',
        'COPY packages/alpha/package.json packages/alpha/package.json',
        'COPY packages/beta/package.json packages/beta/package.json',
        'COPY plugins/gamma/package.json plugins/gamma/package.json',
        'RUN bun install --frozen-lockfile',
        '',
      ].join('\n'),
    );
    expect(() => renderDockerfile('FROM oven/bun:1.4.4\n', synthetic, exemptions)).toThrow(
      'no workspace manifest COPY block',
    );
  });

  test('bun-deps cache paths derive, exempt workspaces excluded', () => {
    expect(bunDepsCachePaths(synthetic, exemptions)).toEqual([
      'node_modules',
      'packages/alpha/node_modules',
      'plugins/gamma/node_modules',
    ]);
    const block = [
      '        path: |',
      '          node_modules',
      '          packages/stale/node_modules',
    ].join('\n');
    const action = `${block}\n${block}\n`;
    const renderedBlock = [
      '        path: |',
      '          node_modules',
      '          packages/alpha/node_modules',
      '          plugins/gamma/node_modules',
    ].join('\n');
    expect(renderBunDepsAction(action, synthetic, exemptions)).toBe(
      `${renderedBlock}\n${renderedBlock}\n`,
    );
    expect(() => renderBunDepsAction(`${block}\n`, synthetic, exemptions)).toThrow(
      'exactly 2 cache path blocks, found 1',
    );
  });

  test('knip workspaces derive from membership plus the delta table', () => {
    const config = {
      '.': { entry: ['.dev/scripts/*.ts'], project: ['.dev/scripts/*.ts'] },
      'packages/alpha': { entry: ['src/index.ts'], project: ['src/**/*.ts'] },
      'packages/beta': { entry: ['src/index.ts'], project: ['src/**/*.ts'] },
      'plugins/gamma': { entry: ['components/Gamma.tsx'], project: ['components/**/*.tsx'] },
    };
    expect(Object.keys(knipWorkspaces(synthetic, exemptions, config))).toEqual([
      '.',
      'packages/alpha',
      'packages/beta',
      'plugins/gamma',
    ]);
    const { 'packages/beta': _dropped, ...missingBeta } = config;
    expect(() => knipWorkspaces(synthetic, exemptions, missingBeta)).toThrow(
      'missing: packages/beta',
    );
    expect(() =>
      knipWorkspaces(synthetic, exemptions, {
        ...config,
        'packages/stale': { entry: ['src/index.ts'], project: ['src/**/*.ts'] },
      }),
    ).toThrow('extra: packages/stale');
  });

  test('real knip.json covers every workspace, core/framework/sdk included', () => {
    const rendered = JSON.parse(renderKnipJson(WORKSPACES)) as {
      workspaces: Record<string, { entry: string[]; project: string[] }>;
    };
    expect(Object.keys(rendered.workspaces)).toEqual(['.', ...WORKSPACES]);
    for (const dir of ['packages/core', 'packages/framework', 'packages/sdk']) {
      expect(rendered.workspaces[dir]).toEqual({
        entry: ['src/index.ts'],
        project: ['src/**/*.{ts,tsx}'],
      });
    }
  });

  test('generated JSON matches Biome formatting rules', () => {
    expect(formatJsonLikeBiome({ entry: ['src/index.ts'], project: ['src/**/*.ts'] })).toBe(
      '{\n  "entry": ["src/index.ts"],\n  "project": ["src/**/*.ts"]\n}\n',
    );
    const long = formatJsonLikeBiome({ entry: ['a'.repeat(60), 'b'.repeat(60)] });
    expect(long).toBe(
      `{\n  "entry": [\n    "${'a'.repeat(60)}",\n    "${'b'.repeat(60)}"\n  ]\n}\n`,
    );
  });

  test('typecheck shards derive: new packages join, unknown layouts fail by name', () => {
    const shards = typecheckShards(
      ['packages/client', 'packages/lib', 'packages/server', 'packages/alpha', 'plugins/gamma'],
      [],
    );
    expect(shards.packages).toEqual(['packages/alpha/src']);
    expect(shards.lib).toEqual(['packages/lib/src']);
    expect(shards.plugins).toEqual(['plugins']);
    expect(shards.server).toEqual(['packages/server/src', 'packages/client/src/db']);
    expect(
      uncoveredTypecheckWorkspaces(
        ['packages/client', 'packages/lib', 'packages/server', 'packages/alpha', 'plugins/gamma'],
        shards,
        [],
      ),
    ).toEqual([]);
    expect(() => typecheckShards(['apps/native'], [])).toThrow(
      'no typecheck shard derivation for apps/native',
    );
  });

  test('real typecheck shards cover core, framework and sdk', () => {
    const shards = typecheckShards(WORKSPACES);
    expect(shards.packages).toEqual([
      'packages/core/src',
      'packages/framework/src',
      'packages/sdk/src',
    ]);
    expect(uncoveredTypecheckWorkspaces(WORKSPACES, shards)).toEqual([]);
  });
});

describe('workspace registry exemptions', () => {
  const packages = new Map<string, WorkspacePackageJson>([
    ['packages/alpha', { name: '@dockflow/alpha', dependencies: { react: '19.3.1' } }],
    ['packages/beta', { name: '@dockflow/beta', exports: { '.': './src/index.ts' } }],
  ]);
  const workspaces = ['packages/alpha', 'packages/beta'];

  test('a dependency-free workspace needs a cache exemption, and only while it holds', () => {
    expect(validateExemptions(workspaces, packages, [])).toEqual([
      expect.stringContaining('"packages/beta" declares no dependencies'),
    ]);
    const exempt: WorkspaceExemption[] = [
      { workspace: 'packages/beta', surface: 'bun-deps-cache', reason: 'no dependencies' },
    ];
    expect(validateExemptions(workspaces, packages, exempt)).toEqual([]);
    const withDeps = new Map(packages);
    withDeps.set('packages/beta', { name: '@dockflow/beta', dependencies: { zod: '4.6.7' } });
    expect(validateExemptions(workspaces, withDeps, exempt)).toEqual([
      expect.stringContaining('"packages/beta" is exempt from bun-deps-cache but declares 1'),
    ]);
  });

  test('tsconfig-paths exemption holds only for a single "." export', () => {
    const exempt: WorkspaceExemption[] = [
      { workspace: 'packages/beta', surface: 'bun-deps-cache', reason: 'no dependencies' },
      { workspace: 'packages/beta', surface: 'tsconfig-paths', reason: 'only "." export' },
    ];
    expect(validateExemptions(workspaces, packages, exempt)).toEqual([]);
    const subpaths = new Map(packages);
    subpaths.set('packages/beta', {
      name: '@dockflow/beta',
      exports: { '.': './src/index.ts', './util/*': './src/util/*.ts' },
    });
    expect(validateExemptions(workspaces, subpaths, exempt)).toEqual([
      expect.stringContaining('exports subpaths (./util/*)'),
    ]);
  });

  test('exemptions name real workspaces and carry reasons', () => {
    expect(
      validateExemptions(workspaces, packages, [
        { workspace: 'packages/ghost', surface: 'knip', reason: 'gone' },
        { workspace: 'packages/beta', surface: 'bun-deps-cache', reason: ' ' },
      ]),
    ).toEqual([
      'exemption for non-workspace "packages/ghost" (knip)',
      'exemption for bun-deps-cache:packages/beta has no reason',
    ]);
    for (const exemption of WORKSPACE_EXEMPTIONS) {
      expect(WORKSPACES).toContain(exemption.workspace);
      expect(exemption.reason.length).toBeGreaterThan(0);
    }
  });

  test('the real registry is structurally valid', () => {
    expect(workspaceRegistryProblems(root)).toEqual([]);
  });
});

describe('generated workspace surfaces are current', () => {
  test('Dockerfile, bun-deps action and knip.json match the registry render', () => {
    const rendered = renderGeneratedWorkspaceFiles(root);
    expect([...rendered.keys()]).toEqual([...GENERATED_WORKSPACE_FILES]);
    for (const [relative, content] of rendered) {
      expect(readFileSync(join(root, relative), 'utf8')).toBe(content);
    }
  });
});
