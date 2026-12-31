/**
 * Workspace registry (issue #1730, formulation A): workspace
 * membership is defined once, in the root `package.json`
 * `workspaces` array, and every other surface derives from it
 * through this module. Nothing else hand-restates the list.
 *
 * Derived surfaces:
 *   - `Dockerfile` workspace-manifest COPY lines (generated block)
 *   - `.github/actions/bun-deps/action.yml` node_modules cache
 *     paths, restore and save (generated blocks)
 *   - `knip.json` workspaces (whole file generated; the per-
 *     workspace entry/project delta lives below, keyed by the
 *     derived membership, so a workspace without a delta — or a
 *     delta without a workspace — fails by name)
 *   - typecheck shards (`.dev/scripts/typecheck.ts` imports
 *     `TYPECHECK_SHARDS`; a new `packages/*` workspace joins the
 *     `packages` shard and a new `plugins/*` workspace is covered
 *     by the `plugins` root automatically)
 *   - tests import `WORKSPACES` instead of restating the list
 *
 * A workspace missing from a surface is an explicit exemption
 * below, with its reason, and each exemption carries a validity
 * condition `validateExemptions` checks against the workspace's
 * own `package.json`, so an exemption cannot outlive its reason.
 *
 *   bun run workspaces:generate        regenerate the surfaces
 *   bun run workspaces:check           exit 1 when a surface drifted
 *
 * The unit tests run the same render/check functions, so drift
 * fails the gate even without running the generator.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const REPO_ROOT = path.resolve(import.meta.dir, '../..');

export type WorkspaceSurface =
  'dockerfile' | 'bun-deps-cache' | 'knip' | 'typecheck' | 'tsconfig-paths';

export interface WorkspaceExemption {
  workspace: string;
  surface: WorkspaceSurface;
  reason: string;
}

/**
 * Every workspace absent from a derived surface, with the reason.
 * `packages/core`, `packages/framework` and `packages/sdk` are
 * dependency-free stubs whose only export is `.`: an isolated
 * install creates no `node_modules` content for them to cache.
 * They are present in the
 * Dockerfile, knip and typecheck derivations like every other
 * workspace.
 */
export const WORKSPACE_EXEMPTIONS: readonly WorkspaceExemption[] = [
  {
    workspace: 'packages/core',
    surface: 'bun-deps-cache',
    reason: 'declares no dependencies, so there is no node_modules content to cache',
  },
  {
    workspace: 'packages/framework',
    surface: 'bun-deps-cache',
    reason: 'declares no dependencies, so there is no node_modules content to cache',
  },
  {
    workspace: 'packages/sdk',
    surface: 'bun-deps-cache',
    reason: 'declares no dependencies, so there is no node_modules content to cache',
  },
];

/** Parse and validate the canonical membership from package.json text. */
export function parseWorkspaces(packageJsonText: string): string[] {
  const parsed = JSON.parse(packageJsonText) as { workspaces?: unknown };
  const workspaces = parsed.workspaces;
  if (!Array.isArray(workspaces) || workspaces.length === 0) {
    throw new Error('workspace-registry: root package.json "workspaces" must be a non-empty array');
  }
  const seen = new Set<string>();
  for (const entry of workspaces) {
    if (
      typeof entry !== 'string' ||
      entry.trim() !== entry ||
      entry === '.' ||
      entry.startsWith('./') ||
      entry.endsWith('/')
    ) {
      throw new Error(`workspace-registry: invalid workspace entry ${JSON.stringify(entry)}`);
    }
    if (seen.has(entry)) {
      throw new Error(`workspace-registry: duplicate workspace "${entry}" in root package.json`);
    }
    seen.add(entry);
  }
  return workspaces as string[];
}

/** The canonical workspace list, read from the root package.json. */
export function readWorkspaces(root: string = REPO_ROOT): string[] {
  return parseWorkspaces(readFileSync(path.join(root, 'package.json'), 'utf8'));
}

export const WORKSPACES: readonly string[] = readWorkspaces();

export function isExempt(
  workspace: string,
  surface: WorkspaceSurface,
  exemptions: readonly WorkspaceExemption[] = WORKSPACE_EXEMPTIONS,
): boolean {
  return exemptions.some((e) => e.workspace === workspace && e.surface === surface);
}

export interface WorkspacePackageJson {
  name?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  exports?: Record<string, unknown>;
}

export function readWorkspacePackage(root: string, dir: string): WorkspacePackageJson {
  return JSON.parse(
    readFileSync(path.join(root, dir, 'package.json'), 'utf8'),
  ) as WorkspacePackageJson;
}

function dependencyCount(pkg: WorkspacePackageJson): number {
  return (
    Object.keys(pkg.dependencies ?? {}).length +
    Object.keys(pkg.devDependencies ?? {}).length +
    Object.keys(pkg.peerDependencies ?? {}).length
  );
}

/**
 * Exemption validity, checked against each workspace's own
 * package.json: an exemption for a non-workspace, without a
 * reason, duplicated, or whose reason no longer holds is a
 * problem, as is a dependency-free workspace with no cache
 * exemption (its cache path would not exist after install).
 */
export function validateExemptions(
  workspaces: readonly string[],
  packages: ReadonlyMap<string, WorkspacePackageJson>,
  exemptions: readonly WorkspaceExemption[] = WORKSPACE_EXEMPTIONS,
): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const exemption of exemptions) {
    const key = `${exemption.surface}:${exemption.workspace}`;
    if (seen.has(key)) problems.push(`duplicate exemption for ${key}`);
    seen.add(key);
    if (!workspaces.includes(exemption.workspace)) {
      problems.push(`exemption for non-workspace "${exemption.workspace}" (${exemption.surface})`);
    }
    if (exemption.reason.trim() === '') {
      problems.push(`exemption for ${key} has no reason`);
    }
  }
  for (const workspace of workspaces) {
    const pkg = packages.get(workspace);
    if (!pkg) {
      problems.push(`workspace "${workspace}" has no readable package.json`);
      continue;
    }
    const deps = dependencyCount(pkg);
    if (isExempt(workspace, 'bun-deps-cache', exemptions) && deps > 0) {
      problems.push(
        `"${workspace}" is exempt from bun-deps-cache but declares ${deps} dependencies; ` +
          'remove the exemption in .dev/scripts/workspace-registry.ts and regenerate',
      );
    }
    if (!isExempt(workspace, 'bun-deps-cache', exemptions) && deps === 0) {
      problems.push(
        `"${workspace}" declares no dependencies, so its node_modules cache path would not ` +
          'exist; add a bun-deps-cache exemption with a reason in .dev/scripts/workspace-registry.ts',
      );
    }
    if (isExempt(workspace, 'tsconfig-paths', exemptions)) {
      const subpaths = Object.keys(pkg.exports ?? {}).filter(
        (subpath) => subpath !== '.' && subpath !== './package.json',
      );
      if (subpaths.length > 0) {
        problems.push(
          `"${workspace}" is exempt from tsconfig-paths but exports subpaths ` +
            `(${subpaths.join(', ')}); add the alias or remove the exemption`,
        );
      }
    }
  }
  return problems;
}

/** Dockerfile manifest COPY lines, in canonical workspace order. */
export function dockerfileCopyLines(
  workspaces: readonly string[],
  exemptions: readonly WorkspaceExemption[] = WORKSPACE_EXEMPTIONS,
): string[] {
  return workspaces
    .filter((dir) => !isExempt(dir, 'dockerfile', exemptions))
    .map((dir) => `COPY ${dir}/package.json ${dir}/package.json`);
}

/** Replace the contiguous workspace-manifest COPY block in a Dockerfile. */
export function renderDockerfile(
  content: string,
  workspaces: readonly string[],
  exemptions: readonly WorkspaceExemption[] = WORKSPACE_EXEMPTIONS,
): string {
  const lines = content.split('\n');
  const copyLine = /^COPY (\S+)\/package\.json \1\/package\.json$/;
  const indices = lines.flatMap((line, index) => (copyLine.test(line) ? [index] : []));
  const first = indices[0];
  if (first === undefined) {
    throw new Error('workspace-registry: Dockerfile has no workspace manifest COPY block');
  }
  if (indices.some((index, offset) => index !== first + offset)) {
    throw new Error(
      'workspace-registry: Dockerfile workspace manifest COPY lines are not contiguous',
    );
  }
  lines.splice(first, indices.length, ...dockerfileCopyLines(workspaces, exemptions));
  return lines.join('\n');
}

/** node_modules cache paths for the bun-deps composite action. */
export function bunDepsCachePaths(
  workspaces: readonly string[],
  exemptions: readonly WorkspaceExemption[] = WORKSPACE_EXEMPTIONS,
): string[] {
  return [
    'node_modules',
    ...workspaces
      .filter((dir) => !isExempt(dir, 'bun-deps-cache', exemptions))
      .map((dir) => `${dir}/node_modules`),
  ];
}

/** Replace both cache `path: |` blocks (restore and save) in bun-deps. */
export function renderBunDepsAction(
  content: string,
  workspaces: readonly string[],
  exemptions: readonly WorkspaceExemption[] = WORKSPACE_EXEMPTIONS,
): string {
  const block = /^( {8}path: \|\n)((?: {10}\S.*\n)+)/gm;
  const paths = bunDepsCachePaths(workspaces, exemptions)
    .map((entry) => `          ${entry}\n`)
    .join('');
  let replaced = 0;
  const rendered = content.replace(block, (_match, header: string) => {
    replaced += 1;
    return `${header}${paths}`;
  });
  if (replaced !== 2) {
    throw new Error(
      `workspace-registry: bun-deps action.yml must have exactly 2 cache path blocks, found ${replaced}`,
    );
  }
  return rendered;
}

export interface KnipWorkspaceConfig {
  entry: string[];
  project: string[];
}

/**
 * Knip entry/project delta per workspace (plus the root `.`).
 * Membership is derived; this table is only the variation, and
 * `knipWorkspaces` fails by name when the two disagree.
 */
export const KNIP_WORKSPACE_CONFIG: Record<string, KnipWorkspaceConfig> = {
  '.': {
    entry: [
      '.dev/scripts/*.ts',
      '.dev/tests/**/*.test.ts',
      '.dev/explorer/run.ts',
      'rsbuild.config.ts',
      'drizzle.config.ts',
    ],
    project: ['.dev/scripts/*.ts', '.dev/tests/**/*.ts', '.dev/explorer/**/*.ts'],
  },
  'packages/client': {
    entry: ['src/index.tsx', 'src/panels/*.tsx'],
    project: ['src/**/*.{ts,tsx}'],
  },
  'packages/core': {
    entry: ['src/index.ts'],
    project: ['src/**/*.{ts,tsx}'],
  },
  'packages/framework': {
    entry: ['src/index.ts'],
    project: ['src/**/*.{ts,tsx}'],
  },
  'packages/lib': {
    entry: [
      'src/accessibility/*.ts',
      'src/account-epoch.ts',
      'src/account-mirror/*.ts',
      'src/apply-shell-layout.ts',
      'src/brand-icons.ts',
      'src/caught-error/*.ts',
      'src/clipboard.ts',
      'src/clipboard/*.ts',
      'src/color/*.ts',
      'src/components/*.tsx',
      'src/components/animated-icon-set.ts',
      'src/components/ui/*.tsx',
      'src/context-menu-config.ts',
      'src/context-target.ts',
      'src/contrast/*.ts',
      'src/dangerous-setting/*.ts',
      'src/date-time/*.ts',
      'src/declarative-layout/*.ts',
      'src/default-pinned-panels.ts',
      'src/density/*.ts',
      'src/form-errors/*.ts',
      'src/geometry-probe/*.ts',
      'src/icon-size-token.ts',
      'src/icon-stroke-style.ts',
      'src/icon-token-for-class.ts',
      'src/input-attributes/*.ts',
      'src/keybinding-when/*.ts',
      'src/keybindings.ts',
      'src/language-pack/*.ts',
      'src/layout-direction/*.ts',
      'src/layout-edit-forms.ts',
      'src/layout-history/*.ts',
      'src/microcopy/*.ts',
      'src/migrate-pinned-panels.ts',
      'src/migrate-setting-keys.ts',
      'src/migrate-theme-vars.ts',
      'src/motion-origin/*.ts',
      'src/motion-preference.ts',
      'src/motion-preference/*.ts',
      'src/notification-preferences/*.ts',
      'src/notifications.ts',
      'src/numeric-input/*.ts',
      'src/omit-undefined.ts',
      'src/omnibar.ts',
      'src/optical-icon-stroke.ts',
      'src/os-notifications/*.ts',
      'src/palette/*.ts',
      'src/panel-ids.ts',
      'src/parse-yaml.ts',
      'src/plugin/index.ts',
      'src/remote-servers/*.ts',
      'src/resolve-preferred-language.ts',
      'src/save-queue/*.ts',
      'src/save-state/*.ts',
      'src/setting-key-aliases.ts',
      'src/settings-defaults.ts',
      'src/settings-history/*.ts',
      'src/settings-schema.ts',
      'src/settings-values.ts',
      'src/settings.ts',
      'src/shell-host/*.ts',
      'src/shell-layout-actions.ts',
      'src/shell-layout.ts',
      'src/shell-layout/*.ts',
      'src/shortcut-chips/*.ts',
      'src/sound-cues/*.ts',
      'src/stringify-yaml.ts',
      'src/svg-preview-stroke-widths.ts',
      'src/switcher/*.ts',
      'src/tab-bar-visibility/*.ts',
      'src/tab-sizing.ts',
      'src/theme-import/*.ts',
      'src/theme-registry.ts',
      'src/theme-var-usage-data.ts',
      'src/theme-registry/*.ts',
      'src/theme-schedule/*.ts',
      'src/theme-stack.ts',
      'src/theme-stack/*.ts',
      'src/theme-var-aliases.ts',
      'src/theme.ts',
      'src/toast/*.ts',
      'src/toolbar-focus.ts',
      'src/toolbar.ts',
      'src/transient-motion.ts',
      'src/ui-scale/*.ts',
      'src/version-history/*.ts',
      'src/vscode-color-map.ts',
      'src/wallpaper/*.ts',
      'src/with-content-keys.ts',
      'src/workbench-options/*.ts',
      'src/document-types.ts',
      'src/download.ts',
      'src/drag/*.ts',
      'src/panel-sidebar/*.ts',
      'src/parse-theme-var-number.ts',
      'src/zoom-steps.ts',
      'src/is-control-character.ts',
      'src/progress/*.ts',
      'src/panel-states/*.ts',
      'src/fetch-all-keyset-pages.ts',
      'src/number-format/*.ts',
      'src/components/panel-states/*.tsx',
      'src/prompt/*.ts',
      'src/confirm/*.ts',
      'src/profile-sync/*.ts',
      'src/perf/*.ts',
      'src/app-search-input-visible.ts',
      'src/resolve-app-search-inputs.ts',
      'src/use-app-search-input.ts',
      'src/close-socket-quietly.ts',
      'src/terminal-sessions/*.ts',
      'src/confirm/*.ts',
      'src/context-bus-core.ts',
      'src/form-recovery/*.ts',
      'src/panel-states/*.ts',
      'src/scroll/*.ts',
      'src/smart-defaults/*.ts',
      'src/clipper-boolean.ts',
      'src/number-format/*.ts',
      'src/components/panel-states/*.tsx',
      'src/panel-ux/*.ts',
      'src/perf/*.ts',
      'src/send-key/*.ts',
    ],
    project: ['src/**/*.{ts,tsx}'],
  },
  'packages/sdk': {
    entry: ['src/index.ts'],
    project: ['src/**/*.{ts,tsx}'],
  },
  'packages/server': {
    // Beyond the bundled index, the raw runtime files package-server.ts
    // copies beside server.js and spawns by path (RUNTIME_FILES) are
    // entry points too: mock ACP agent, packaged migrator, and the
    // integrated desktop launcher the native shell spawns.
    entry: [
      'src/index.ts',
      'src/acp/mock-agent.ts',
      'src/db/migrate.ts',
      'src/integrated-launcher.ts',
    ],
    project: ['src/**/*.{ts,tsx}'],
  },
  'plugins/diagram': {
    entry: ['components/FlowPanel.tsx', 'functions/diagram-model.ts'],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/layout': {
    entry: ['components/LayoutEditorPanel.tsx'],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/document': {
    entry: [
      'components/DocumentPanel.tsx',
      'components/PdfPanel.tsx',
      'components/PdfTools.tsx',
      'functions/*.ts',
    ],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/sheet': {
    entry: [
      'components/SheetPanel.tsx',
      'components/sheet/sheet-file-section.tsx',
      'functions/sheet-model.ts',
    ],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/image': {
    entry: ['components/ImagePanel.tsx', 'components/ImagePanelIcon.tsx', 'functions/*.ts'],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/vector': {
    entry: ['components/IllustratorPanel.tsx', 'functions/*.ts'],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/code': {
    entry: [
      'components/EditorBreadcrumbs.tsx',
      'components/EditorExternalChangeBanner.tsx',
      'components/ProblemsPanel.tsx',
      'functions/editor-breadcrumb-segments.ts',
      'functions/filter-problem-files.ts',
    ],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/terminal': {
    entry: ['components/TerminalPanel.tsx'],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/appearance': {
    entry: ['components/AppearancePanel.tsx', 'components/ThemeEditor.tsx'],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/git': {
    entry: ['components/GitPanel.tsx', 'components/SourceControl.tsx'],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/forge': {
    entry: [
      'components/GitHubPanel.tsx',
      'components/GitHubBrowser.tsx',
      'components/GitHubConnectDialog.tsx',
      'components/RepoSelector.tsx',
    ],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/pcb': {
    entry: ['components/KicadPanel.tsx', 'functions/*.ts'],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/keychain': {
    entry: [
      'components/KeychainPanel.tsx',
      'components/KeychainBridgeHost.tsx',
      'components/keychain-share-redeem-host.tsx',
      'functions/*.ts',
    ],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/3d': {
    entry: ['components/BlenderPanel.tsx', 'functions/*.ts'],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/preferences': {
    entry: ['components/SettingsPanel.tsx', 'components/SettingsButton.tsx', 'functions/*.ts'],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/cad': {
    entry: ['components/CadPanel.tsx', 'functions/*.ts'],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/browser': {
    entry: ['components/BrowserPanel.tsx', 'functions/*.ts'],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/slide': {
    entry: ['components/SlidePanel.tsx', 'functions/*.ts'],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/remote': {
    entry: [
      'components/RemotePanel.tsx',
      'components/HostSwitcher.tsx',
      'components/RemoteServerSwitcher.tsx',
      'components/HostAccessAdmin.tsx',
      'functions/**/*.ts',
    ],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/explorer': {
    entry: [
      'components/FileExplorerPanel.tsx',
      'components/SearchEditorPanel.tsx',
      'components/FileTree.tsx',
      'components/SearchView.tsx',
      'components/file-icons.tsx',
      'functions/**/*.ts',
    ],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/agent': {
    entry: [
      'components/AgentPanel.tsx',
      'components/McpUiCommandHost.tsx',
      'components/agent/api.ts',
      'components/agent/markdown.tsx',
      'functions/**/*.ts',
    ],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
  'plugins/database': {
    entry: ['functions/**/*.ts'],
    project: ['functions/**/*.ts'],
  },
  'plugins/music': {
    entry: [
      'components/MusicPanel.tsx',
      'components/MusicStatusElement.tsx',
      'components/client-entry.ts',
      'functions/**/*.ts',
    ],
    project: ['components/**/*.{ts,tsx}', 'functions/**/*.ts'],
  },
};

export const KNIP_IGNORE: string[] = [
  'packages/client/src/components/hairline/**',
  'packages/client/src/components/react-bits/**',
  'packages/client/src/rsbuild-env.d.ts',
];

export const KNIP_IGNORE_DEPENDENCIES: string[] = [
  'tailwindcss',
  '@tailwindcss/postcss',
  'postcss',
  'typescript',
  'drizzle-kit',
  '@dagrejs/dagre',
  '@gsap/react',
  '@hugeicons/core-free-icons',
  '@hugeicons/react',
  '@mercuryworkshop/bare-mux',
  '@mercuryworkshop/scramjet',
  '@myriaddreamin/typst.ts',
  '@react-three/drei',
  '@react-three/fiber',
  '@shadcn/react',
  '@tanstack/react-virtual',
  '@tauri-apps/api',
  '@tiptap/extension-link',
  '@tiptap/extension-table-cell',
  '@tiptap/extension-table-header',
  '@tiptap/extension-table-row',
  '@tiptap/extension-underline',
  '@use-gesture/react',
  'clsx',
  'dockview',
  'dugite',
  'eruda',
  'gsap',
  'matter-js',
  'ogl',
  'simple-icons',
  'tailwind-merge',
  'three',
  'vgpu',
  '@better-auth/cli',
  '@types/matter-js',
  '@types/three',
  'tw-animate-css',
  'clipper2-wasm',
  '@napi-rs/canvas',
];

/** Knip workspaces object: root first, then canonical order. */
export function knipWorkspaces(
  workspaces: readonly string[],
  exemptions: readonly WorkspaceExemption[] = WORKSPACE_EXEMPTIONS,
  config: Record<string, KnipWorkspaceConfig> = KNIP_WORKSPACE_CONFIG,
): Record<string, KnipWorkspaceConfig> {
  const expected = ['.', ...workspaces.filter((dir) => !isExempt(dir, 'knip', exemptions))];
  const missing = expected.filter((dir) => !(dir in config));
  const extra = Object.keys(config).filter((dir) => !expected.includes(dir));
  if (missing.length > 0 || extra.length > 0) {
    throw new Error(
      'workspace-registry: knip delta in .dev/scripts/workspace-registry.ts disagrees with ' +
        `root package.json workspaces (missing: ${missing.join(', ') || 'none'}; ` +
        `extra: ${extra.join(', ') || 'none'})`,
    );
  }
  return Object.fromEntries(expected.map((dir) => [dir, config[dir] as KnipWorkspaceConfig]));
}

/**
 * JSON rendering matching the repo's Biome format (line width
 * 100): primitive arrays collapse onto one line when they fit,
 * everything else expands. Generated JSON therefore survives
 * `biome format` unchanged instead of drifting against it.
 */
export function formatJsonLikeBiome(value: unknown): string {
  const render = (current: unknown, indent: number, prefixLength: number): string => {
    if (Array.isArray(current)) {
      if (current.every((item) => item === null || typeof item !== 'object')) {
        const single = `[${current.map((item) => JSON.stringify(item)).join(', ')}]`;
        if (indent + prefixLength + single.length + 1 <= 100) return single;
      }
      if (current.length === 0) return '[]';
      const pad = ' '.repeat(indent + 2);
      const items = current.map((item) => `${pad}${render(item, indent + 2, 0)}`);
      return `[\n${items.join(',\n')}\n${' '.repeat(indent)}]`;
    }
    if (current !== null && typeof current === 'object') {
      const entries = Object.entries(current as Record<string, unknown>);
      if (entries.length === 0) return '{}';
      const pad = ' '.repeat(indent + 2);
      const items = entries.map(([key, item]) => {
        const prefix = `${JSON.stringify(key)}: `;
        return `${pad}${prefix}${render(item, indent + 2, prefix.length)}`;
      });
      return `{\n${items.join(',\n')}\n${' '.repeat(indent)}}`;
    }
    return JSON.stringify(current) as string;
  };
  return `${render(value, 0, 0)}\n`;
}

/** The whole generated knip.json. */
export function renderKnipJson(
  workspaces: readonly string[],
  exemptions: readonly WorkspaceExemption[] = WORKSPACE_EXEMPTIONS,
  config: Record<string, KnipWorkspaceConfig> = KNIP_WORKSPACE_CONFIG,
): string {
  return formatJsonLikeBiome({
    $schema: 'https://unpkg.com/knip@5/schema.json',
    ignore: KNIP_IGNORE,
    workspaces: knipWorkspaces(workspaces, exemptions, config),
    ignoreDependencies: KNIP_IGNORE_DEPENDENCIES,
    ignoreExportsUsedInFile: true,
    ignoreBinaries: ['useradd'],
  });
}

/**
 * Typecheck shard partition, derived from membership. The client
 * partition by `src/` area is the delta; every other `packages/*`
 * workspace joins the `packages` shard by its `src/` root and
 * `plugins/*` workspaces are covered by the `plugins` root (or
 * their own roots when one is exempt). A workspace outside
 * `packages/` and `plugins/` fails by name instead of silently
 * escaping typechecking.
 */
export function typecheckShards(
  workspaces: readonly string[],
  exemptions: readonly WorkspaceExemption[] = WORKSPACE_EXEMPTIONS,
): Record<string, string[]> {
  const covered = (dir: string) =>
    workspaces.includes(dir) && !isExempt(dir, 'typecheck', exemptions);
  const unknown = workspaces.filter(
    (dir) =>
      !isExempt(dir, 'typecheck', exemptions) &&
      !dir.startsWith('packages/') &&
      !dir.startsWith('plugins/'),
  );
  if (unknown.length > 0) {
    throw new Error(
      `workspace-registry: no typecheck shard derivation for ${unknown.join(', ')}; ` +
        'extend typecheckShards in .dev/scripts/workspace-registry.ts',
    );
  }
  const shards: Record<string, string[]> = {};
  if (covered('packages/client')) {
    shards.components = ['packages/client/src/components'];
    shards['client-lib'] = ['packages/client/src/lib'];
  }
  if (covered('packages/lib')) shards.lib = ['packages/lib/src'];
  const otherPackages = workspaces.filter(
    (dir) =>
      dir.startsWith('packages/') &&
      dir !== 'packages/client' &&
      dir !== 'packages/lib' &&
      dir !== 'packages/server' &&
      !isExempt(dir, 'typecheck', exemptions),
  );
  if (otherPackages.length > 0) {
    shards.packages = otherPackages.map((dir) => `${dir}/src`);
  }
  const plugins = workspaces.filter(
    (dir) => dir.startsWith('plugins/') && !isExempt(dir, 'typecheck', exemptions),
  );
  const anyPluginExempt = workspaces.some(
    (dir) => dir.startsWith('plugins/') && isExempt(dir, 'typecheck', exemptions),
  );
  if (plugins.length > 0) shards.plugins = anyPluginExempt ? plugins : ['plugins'];
  if (covered('packages/server')) {
    // The db tree lives under packages/server/src/db, inside this root.
    shards.server = ['packages/server/src'];
  }
  if (covered('packages/client')) {
    shards.app = [
      'packages/client/src/panels',
      'packages/client/src/i18n',
      'packages/client/src/hooks',
      'packages/client/src/store',
      'packages/client/src/App.tsx',
      'packages/client/src/index.tsx',
      'packages/client/src/rsbuild-env.d.ts',
      'packages/client/src/untyped-packages.d.ts',
    ];
  }
  shards.scripts = ['.dev/scripts'];
  shards.tests = ['.dev/tests', 'rsbuild.config.ts', 'drizzle.config.ts'];
  shards.explorer = ['.dev/explorer'];
  return shards;
}

export const TYPECHECK_SHARDS: Record<string, string[]> = typecheckShards(WORKSPACES);

/** Workspaces no typecheck shard root covers (and not exempt). */
export function uncoveredTypecheckWorkspaces(
  workspaces: readonly string[],
  shards: Record<string, string[]>,
  exemptions: readonly WorkspaceExemption[] = WORKSPACE_EXEMPTIONS,
): string[] {
  const roots = Object.values(shards).flat();
  return workspaces.filter(
    (dir) =>
      !isExempt(dir, 'typecheck', exemptions) &&
      !roots.some(
        (root) => root === dir || root.startsWith(`${dir}/`) || dir.startsWith(`${root}/`),
      ),
  );
}

export const GENERATED_WORKSPACE_FILES = [
  'Dockerfile',
  '.github/actions/bun-deps/action.yml',
  'knip.json',
] as const;

/** Rendered contents of every generated surface, keyed by repo path. */
export function renderGeneratedWorkspaceFiles(root: string = REPO_ROOT): Map<string, string> {
  const workspaces = readWorkspaces(root);
  return new Map([
    [
      'Dockerfile',
      renderDockerfile(readFileSync(path.join(root, 'Dockerfile'), 'utf8'), workspaces),
    ],
    [
      '.github/actions/bun-deps/action.yml',
      renderBunDepsAction(
        readFileSync(path.join(root, '.github/actions/bun-deps/action.yml'), 'utf8'),
        workspaces,
      ),
    ],
    ['knip.json', renderKnipJson(workspaces)],
  ]);
}

/**
 * Structural problems in the registry itself: invalid exemptions,
 * a workspace with neither a tsconfig path alias nor an
 * exemption (or both), typecheck coverage gaps, and a knip delta
 * disagreeing with membership.
 */
export function workspaceRegistryProblems(root: string = REPO_ROOT): string[] {
  const workspaces = readWorkspaces(root);
  const packages = new Map(
    workspaces.map((dir) => [dir, readWorkspacePackage(root, dir)] as const),
  );
  const problems = validateExemptions(workspaces, packages);
  const tsconfig = JSON.parse(readFileSync(path.join(root, 'tsconfig.json'), 'utf8')) as {
    compilerOptions?: { paths?: Record<string, string[]> };
  };
  const aliasKeys = Object.keys(tsconfig.compilerOptions?.paths ?? {});
  for (const dir of workspaces) {
    const name = packages.get(dir)?.name;
    if (!name) {
      problems.push(`workspace "${dir}" package.json has no name`);
      continue;
    }
    const aliased = aliasKeys.some((key) => key === name || key.startsWith(`${name}/`));
    if (!aliased && !isExempt(dir, 'tsconfig-paths')) {
      problems.push(
        `workspace "${dir}" (${name}) has no tsconfig path alias and no tsconfig-paths exemption`,
      );
    }
    if (aliased && isExempt(dir, 'tsconfig-paths')) {
      problems.push(
        `workspace "${dir}" (${name}) has a tsconfig alias but is exempt from tsconfig-paths`,
      );
    }
  }
  for (const dir of uncoveredTypecheckWorkspaces(workspaces, typecheckShards(workspaces))) {
    problems.push(`workspace "${dir}" is covered by no typecheck shard and is not exempt`);
  }
  try {
    knipWorkspaces(workspaces);
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }
  return problems;
}

if (import.meta.main) {
  const check = process.argv.includes('--check');
  const problems = workspaceRegistryProblems(REPO_ROOT);
  if (problems.length > 0) {
    for (const problem of problems) console.error(`workspace-registry: ${problem}`);
    process.exit(1);
  }
  const drifted: string[] = [];
  for (const [relative, content] of renderGeneratedWorkspaceFiles(REPO_ROOT)) {
    const absolute = path.join(REPO_ROOT, relative);
    const current = existsSync(absolute) ? readFileSync(absolute, 'utf8') : null;
    if (current === content) continue;
    drifted.push(relative);
    if (!check) {
      const temp = `${absolute}.tmp-${process.pid}`;
      writeFileSync(temp, content);
      renameSync(temp, absolute);
    }
  }
  if (check && drifted.length > 0) {
    console.error(
      `generated workspace surfaces have drifted: ${drifted.join(', ')} — ` +
        'run `bun run workspaces:generate`',
    );
    process.exit(1);
  }
  console.log(
    drifted.length === 0
      ? 'generated workspace surfaces are current'
      : `generated workspace surfaces written: ${drifted.join(', ')}`,
  );
}
