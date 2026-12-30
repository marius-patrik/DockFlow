import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildThemeVarUsage } from './build-theme-var-usage';
import { renderThemeVarUsageParts } from './render-theme-var-usage-parts';

export type ThemeVarUsage = Record<string, { area: string; count: number }[]>;

export const EXCLUDED = [
  'packages/client/src/components/hairline/',
  'packages/client/src/components/react-bits/',
  'packages/lib/src/theme-registry.ts',
  'packages/lib/src/theme-registry/',
  'packages/client/src/lib/theme-var-usage-data.ts',
  'packages/client/src/lib/theme-var-usage-data/',
  'packages/client/src/theme-defaults.generated.css',
];

if (import.meta.main) {
  const root = path.resolve(import.meta.dir, '../..');
  const usage = buildThemeVarUsage(root);
  const { entry, parts } = renderThemeVarUsageParts(usage);
  const partsDir = path.join(root, 'packages/client/src/lib/theme-var-usage-data');
  rmSync(partsDir, { recursive: true, force: true });
  mkdirSync(partsDir, { recursive: true });
  for (const part of parts) writeFileSync(path.join(partsDir, part.name), part.text);
  writeFileSync(path.join(root, 'packages/client/src/lib/theme-var-usage-data.ts'), entry);
  console.log(`theme-var-usage: ${Object.keys(usage).length} variables indexed`);
}
