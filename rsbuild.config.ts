import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { animatedIconSubsetPath } from './.dev/scripts/animated-icon-subset';
import { deriveAppVersion } from './packages/server/src/derive-app-version';

/**
 * Commit-count version (.agents/requirements/commit-count-versioning.md):
 * `<major>.<minor>.<build>`, build = total git commit count, never
 * resetting. Release builds pass DOCKFLOW_COMMIT_COUNT from the
 * version job so this shallow checkout derives the canonical build.
 * Injected at dev/build start so the displayed version equals the
 * commit built from; merges restart the dev server, which recomputes it. No .git (packaged
 * source) falls back to the stamped package.json version. Derivation
 * is shared with the server and the version scripts
 * (packages/server/src/derive-app-version.ts).
 */
function appVersion(): string {
  const pkg = JSON.parse(
    readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf8'),
  ) as {
    version: string;
  };
  return deriveAppVersion({ baseVersion: pkg.version, cwd: import.meta.dirname });
}

export default defineConfig({
  root: import.meta.dirname,
  plugins: [pluginReact()],
  source: {
    entry: { index: './packages/client/src/index.tsx' },
    define: {
      // biome-ignore lint/style/useNamingConvention: build-time define name is the contract
      __DOCKFLOW_APP_VERSION__: JSON.stringify(appVersion()),
      // Integrated desktop build pairs with its bundled local server
      // automatically (issue #1900); brainless builds leave this empty
      // and pair with a configurable, persisted remote API base.
      // biome-ignore lint/style/useNamingConvention: build-time define name is the contract
      __DOCKFLOW_INTEGRATED_ORIGIN__: JSON.stringify(
        process.env.DOCKFLOW_INTEGRATED === '1' ? 'http://127.0.0.1:3001' : '',
      ),
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'packages/client/src'),
      '@dockflow/client': path.resolve(import.meta.dirname, 'packages/client/src'),
      '@dockflow/lib': path.resolve(import.meta.dirname, 'packages/lib/src'),
      '@dockflow/server': path.resolve(import.meta.dirname, 'packages/server/src'),
      // lucide-animated's barrel does not tree-shake; bundle only the
      // icons packages/ + plugins/ actually import (generated subset,
      // .dev/scripts/animated-icon-subset.ts). Exact-match alias so
      // type resolution still reaches the real package.
      'lucide-animated$': animatedIconSubsetPath(import.meta.dirname),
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
