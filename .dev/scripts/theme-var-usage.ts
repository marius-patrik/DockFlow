/**
 * Theme-var "where used" index (styling §X,
 * .agents/requirements/styling-structured-editors.md): scans the client,
 * lib and plugins for `var(--name)` consumptions of registered theme
 * variables and writes the generated index the theme editor reads
 * (`packages/lib/src/theme-var-usage-data.ts`). Vendor dirs, the registry and
 * its generated CSS defaults (defaults are chaining, shown separately)
 * and the generated index itself are excluded. A unit test re-scans and fails when the index is
 * stale; regenerate with `bun .dev/scripts/theme-var-usage.ts`.
 */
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
  'packages/lib/src/theme-var-usage-data.ts',
  'packages/lib/src/theme-var-usage-data/',
  'packages/client/src/theme-defaults.generated.css',
  'packages/client/src/lib/theme-registry.ts',
  'packages/client/src/lib/theme-registry/',
  'plugins/appearance/functions/theme-var-usage-data.ts',
];

export { buildThemeVarUsage } from './build-theme-var-usage';
export { renderThemeVarUsage } from './render-theme-var-usage';
export { renderThemeVarUsageParts } from './render-theme-var-usage-parts';

if (import.meta.main) {
  const root = path.resolve(import.meta.dir, '../..');
  const usage = buildThemeVarUsage(root);
  const { entry, parts } = renderThemeVarUsageParts(usage);
  const partsDir = path.join(root, 'packages/lib/src/theme-var-usage-data');
  rmSync(partsDir, { recursive: true, force: true });
  mkdirSync(partsDir, { recursive: true });
  for (const part of parts) writeFileSync(path.join(partsDir, part.name), part.text);
  writeFileSync(path.join(root, 'packages/lib/src/theme-var-usage-data.ts'), entry);
  console.log(`theme-var-usage: ${Object.keys(usage).length} variables indexed`);
}
