import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { THEME_VARIABLES } from '../../packages/lib/src/theme-registry';
import { EXCLUDED, type ThemeVarUsage } from './theme-var-usage';

function areaOf(relativePath: string): string {
  if (relativePath === 'packages/client/src/index.css') return 'index.css';
  const segments = relativePath.split('/');
  return segments[1] ?? 'src';
}

export function buildThemeVarUsage(root: string): ThemeVarUsage {
  const registered = new Set(THEME_VARIABLES.map((variable) => variable.name));
  const counts = new Map<string, Map<string, number>>();
  const files = globSync(
    [
      'packages/client/src/**/*.{ts,tsx,css}',
      'packages/lib/src/**/*.{ts,tsx,css}',
      'plugins/**/*.{ts,tsx,css}',
    ],
    { cwd: root },
  ).sort();
  for (const file of files) {
    if (EXCLUDED.some((prefix) => file.startsWith(prefix))) continue;
    const text = readFileSync(path.join(root, file), 'utf8');
    for (const match of text.matchAll(/var\(\s*(--[\w-]+)/g)) {
      const name = match[1]!;
      if (!registered.has(name)) continue;
      const area = areaOf(file);
      const byArea = counts.get(name) ?? new Map<string, number>();
      byArea.set(area, (byArea.get(area) ?? 0) + 1);
      counts.set(name, byArea);
    }
  }
  const usage: ThemeVarUsage = {};
  for (const name of [...counts.keys()].sort()) {
    usage[name] = [...(counts.get(name) ?? new Map())]
      .map(([area, count]) => ({ area, count }))
      .sort((a, b) => b.count - a.count || a.area.localeCompare(b.area));
  }
  return usage;
}
