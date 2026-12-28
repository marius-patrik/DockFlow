import path from 'node:path';
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

export default defineConfig({
  plugins: [pluginReact()],
  resolve: {
    alias: {
      '@': path.resolve(process.cwd(), 'src'),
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
            // Dockflow config/data documents are YAML, imported as raw
            // text and parsed by src/lib/parse-yaml.ts.
            test: /\.ya?ml$/,
            type: 'asset/source',
          },
        ],
      },
    },
  },
  server: {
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
