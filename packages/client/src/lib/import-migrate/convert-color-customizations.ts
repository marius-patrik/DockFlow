import { VSCODE_COLOR_MAP } from '@dockflow/lib/vscode-color-map';

/**
 * VS Code `workbench.colorCustomizations` → merged
 * `appearance.themeVars` for the active light/dark mode, through the
 * existing VSCODE_COLOR_MAP. Null when no colour key is recognised.
 * Only hex colours land in CSS vars; anything else is dropped.
 */
export function convertColorCustomizations(
  value: Record<string, unknown>,
  current: Record<string, unknown>,
): { themeVars: Record<string, unknown>; label: string } | null {
  const isRecord = (entry: unknown): entry is Record<string, unknown> =>
    typeof entry === 'object' && entry !== null && !Array.isArray(entry);
  const mode = current['appearance.theme'] === 'light' ? 'light' : 'dark';
  const existing = isRecord(current['appearance.themeVars']) ? current['appearance.themeVars'] : {};
  const vars: Record<string, string> = {
    ...(isRecord(existing[mode]) ? (existing[mode] as Record<string, string>) : {}),
  };
  let converted = 0;
  for (const [colorKey, color] of Object.entries(value)) {
    const mappedVar = VSCODE_COLOR_MAP[colorKey];
    if (
      mappedVar &&
      typeof color === 'string' &&
      /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color.trim())
    ) {
      vars[mappedVar] = color.trim();
      converted++;
    }
  }
  if (converted === 0) return null;
  return {
    themeVars: { ...existing, [mode]: vars },
    label: `${converted} colours (${mode})`,
  };
}
