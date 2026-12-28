import { globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

/**
 * lucide-animated ships one 1.4 MB barrel (440 icons) and rspack does
 * not tree-shake it: `sideEffects: false` (rule or package field) still
 * retains every `forwardRef(...)` icon in the initial chunk (verified
 * 2026-12-28: 437/440 icon names in initial JS, bundle budget red).
 * Same cure as simple-icons -> src/lib/brand-icons.ts: bundle only the
 * icons src actually imports. The subset is generated here, at config
 * load, from the installed package (each icon block is self-contained
 * with aliased imports) and aliased over the package name; types still
 * resolve from the package. Adding a new animated icon needs a dev
 * restart so this scan picks it up — a missing export fails loudly.
 */
function animatedIconSubsetPath(): string {
  const root = process.cwd();
  const used = new Set<string>();
  for (const file of globSync('src/**/*.{ts,tsx}', { cwd: root })) {
    const text = readFileSync(path.join(root, file), 'utf8');
    for (const match of text.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]lucide-animated['"]/g)) {
      for (const entry of (match[1] ?? '').split(',')) {
        const name = entry
          .trim()
          .split(/\s+as\s+/)[0]
          ?.trim();
        if (name) used.add(name);
      }
    }
  }
  const pkg = readFileSync(path.join(root, 'node_modules/lucide-animated/dist/index.js'), 'utf8');
  const exportBlock = pkg.slice(pkg.lastIndexOf('\nexport {'));
  const varForExport = new Map<string, string>();
  for (const match of exportBlock.matchAll(
    /^\s*([A-Za-z0-9_]+)(?:\s+as\s+([A-Za-z0-9_]+))?,?$/gm,
  )) {
    if (match[1]) varForExport.set(match[2] ?? match[1], match[1]);
  }
  const starts = [...pkg.matchAll(/^\/\/ src\/icons\/[A-Za-z0-9]+\.tsx$/gm)];
  const blockForIcon = new Map<string, string>();
  starts.forEach((match, index) => {
    const end = starts[index + 1]?.index ?? pkg.lastIndexOf('\nexport {');
    const text = pkg.slice(match.index, end);
    // Every icon block ends `<var>.displayName = "<var>"`; the var is
    // not always the export name (FILE_TEXT -> FileTextIcon,
    // RotateCCWIcon -> RotateCcwIcon), so key blocks by var.
    const varName = text.match(/^([A-Za-z0-9_]+)\.displayName = /m)?.[1];
    if (varName) blockForIcon.set(varName, text);
  });
  const parts = ['function cn(...classes) { return classes.filter(Boolean).join(" "); }'];
  const exportsList: string[] = [];
  for (const name of [...used].sort()) {
    const varName = varForExport.get(name);
    const block = varName ? blockForIcon.get(varName) : undefined;
    if (!varName || !block) {
      throw new Error(`lucide-animated subset: cannot extract ${name}; package shape changed`);
    }
    parts.push(block);
    exportsList.push(varName === name ? name : `${varName} as ${name}`);
  }
  parts.push(`export { ${exportsList.join(', ')} };`);
  const outDir = path.join(root, 'node_modules/.cache/dockflow');
  mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'lucide-animated-subset.js');
  writeFileSync(outFile, parts.join('\n'));
  return outFile;
}

export default defineConfig({
  plugins: [pluginReact()],
  resolve: {
    alias: {
      '@': path.resolve(process.cwd(), 'src'),
      'lucide-animated$': animatedIconSubsetPath(),
    },
  },
  html: {
    title: 'Dockflow',
  },
  dev: {
    // Compile lazy panel chunks on first request instead of bundling the
    // whole app (Monaco/mermaid/pdf/tiptap/…) before first paint in dev.
    lazyCompilation: true,
  },
  performance: {
    buildCache: true,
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
