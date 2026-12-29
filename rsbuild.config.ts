import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { versionForCommitCount } from './packages/client/src/lib/help/version-for-commit-count';

/**
 * Commit-count version (.agents/notes/plans/commit-count-versioning.md):
 * semver parts sum to the total git commit count, never resetting.
 * Injected at dev/build start so the displayed version equals the
 * commit built from; merges restart the dev server, which recomputes it. No .git (packaged
 * source) falls back to the stamped package.json version.
 */
function appVersion(): string {
  const pkg = JSON.parse(
    readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf8'),
  ) as {
    version: string;
  };
  const override = Number(process.env.DOCKFLOW_COMMIT_COUNT);
  let count = Number.isFinite(override) && override > 0 ? Math.floor(override) : null;
  if (count === null) {
    try {
      const parsed = Number(
        execFileSync('git', ['rev-list', '--count', 'HEAD'], {
          cwd: import.meta.dirname,
          encoding: 'utf8',
          timeout: 10000,
        }).trim(),
      );
      count = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    } catch {
      count = null;
    }
  }
  if (count === null) return pkg.version;
  return versionForCommitCount(pkg.version, count);
}

export default defineConfig({
  root: import.meta.dirname,
  plugins: [pluginReact()],
  source: {
    entry: { index: './packages/client/src/index.tsx' },
    define: {
      __DOCKFLOW_APP_VERSION__: JSON.stringify(appVersion()),
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'packages/client/src'),
      '@dockflow/client': path.resolve(import.meta.dirname, 'packages/client/src'),
      '@dockflow/lib': path.resolve(import.meta.dirname, 'packages/lib/src'),
      '@dockflow/server': path.resolve(import.meta.dirname, 'packages/server/src'),
    },
  },
  html: {
    title: 'Dockflow',
  },
  dev: {
    // Eager-compile every panel chunk at dev start: lazy compilation made
    // each tab's first open wait on a full chunk compile (minutes under
    // parallel-agent load). Tabs must open instantly; pay once at start,
    // buildCache makes restarts cheap.
    lazyCompilation: false,
  },
  performance: {
    buildCache: true,
  },
  tools: {
    rspack: {
      module: {
        rules: [
          {
            // lucide-animated ships one 1.4 MB barrel without
            // "sideEffects": false, so every animated icon lands in the
            // initial chunk. It is pure icon components — mark it
            // side-effect-free so unused icons tree-shake away.
            test: /node_modules[\\/]lucide-animated[\\/]/,
            sideEffects: false,
          },
          {
            // jassub's worker loads its WASM glue via a runtime URL
            // (import(data.wasmWorkerUrl), already webpackIgnore'd);
            // rspack cannot bundle an unknown path and warns on every
            // compile. Leave dynamic import() native in this package.
            test: /node_modules[\\/]jassub[\\/]/,
            parser: { importDynamic: false },
          },
          {
            // Dockflow config/data documents are YAML, imported as raw
            // text and parsed by packages/client/src/lib/parse-yaml.ts.
            test: /\.ya?ml$/,
            type: 'asset/source',
          },
        ],
      },
    },
  },
  server: {
    // Client-package static assets are copied verbatim to the served
    // root on build (and served in dev), so packages/client/assets/
    // scramjet/sw.js is /scramjet/sw.js — the service-worker scope.
    publicDir: {
      name: 'packages/client/assets',
      copyOnBuild: true,
      watch: true,
    },
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        ws: true,
      },
    },
  },
});
