/**
 * Icon theme resolution (ui-icons.json / file-icons.json layers).
 * Settings keys: appearance.uiIconPack / fileIconPack, colour modes +
 * tints, iconSize, iconStrokeWidth, panelIconMappings (panelId -> icon
 * name or custom:<id>), fileIconMappings (extension or filename -> icon
 * name / brand:<slug> / custom:<id>, optionally {icon,color}; `file`,
 * `folder`, `folder-open` and `folder:<name>` keys included), and
 * customIcons ([{id,name,svg}] uploaded SVGs, per account). Standalone
 * packs import/export via `packages/client/src/lib/icon-pack/` (native JSON + VS Code
 * file/product icon themes), contract .agents/notes/plans/styling-icon-pack.md.
 */

import { useEffect } from 'react';
import { parseIconMappings } from '@/lib/icon-pack/parse-icon-mappings';
import {
  type IconThemeVariant,
  resolveIconThemeVariant,
} from '@/lib/icon-pack/resolve-icon-theme-variant';
import { sanitizeSvg } from '@/lib/sanitize-svg';
import { useSetting } from '@/lib/settings';
import { ensureIconThemeFonts } from '@/lib/vscode-format/ensure-icon-theme-fonts';
import { useAppStore } from '@/store/app-store';
export { sanitizeSvg };
export interface CustomIcon {
  id: string;
  name: string;
  svg: string;
}
export interface IconMapping {
  icon: string;
  color?: string | undefined;
export interface IconTheme {
  uiPack: 'animated' | 'static' | 'codicons';
  filePack: 'brand' | 'generic' | 'seti';
  uiColorMode: 'inherit' | 'monochrome' | 'tint';
  fileColorMode: 'brand' | 'monochrome' | 'tint';
  uiTint: string;
  fileTint: string;
  size: number;
  strokeWidth: number;
  panelMappings: Record<string, IconMapping>;
  fileMappings: Record<string, IconMapping>;
  customIcons: CustomIcon[];
  /** VS Code icon-theme variant table to apply (light / highContrast). */
  variant: IconThemeVariant;
export function parseCustomIcons(raw: unknown): CustomIcon[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry): CustomIcon[] => {
    if (!entry || typeof entry !== 'object') return [];
    const icon = entry as Record<string, unknown>;
    if (typeof icon.id !== 'string' || typeof icon.svg !== 'string') return [];
    return [
      {
        id: icon.id,
        name: typeof icon.name === 'string' ? icon.name : icon.id,
        svg: sanitizeSvg(icon.svg),
      },
    ];
  });
export function useIconTheme(): IconTheme {
  const uiPack = useSetting<string>('appearance.uiIconPack');
  const filePack = useSetting<string>('appearance.fileIconPack');
  const uiColorMode = useSetting<string>('appearance.uiIconColorMode');
  const fileColorMode = useSetting<string>('appearance.fileIconColorMode');
  const uiTint = useSetting<string>('appearance.uiIconTint');
  const fileTint = useSetting<string>('appearance.fileIconTint');
  const size = useSetting<number>('appearance.iconSize');
  const strokeWidth = useSetting<number>('appearance.iconStrokeWidth');
  const panelMappings = useSetting<unknown>('appearance.panelIconMappings');
  const fileMappings = useSetting<unknown>('appearance.fileIconMappings');
  const customIcons = useSetting<unknown>('appearance.customIcons');
  const resolvedMode = useAppStore((state) => state.resolvedTheme);
  const increaseContrast = useSetting<unknown>('appearance.increaseContrast');
  const iconThemeDocuments = useSetting<unknown>('appearance.vscodeIconThemeDocuments');
  // Imported VS Code icon-theme fonts register once per family so
  // font-glyph custom icons render (PLAN 29).
  useEffect(() => {
    ensureIconThemeFonts(iconThemeDocuments);
  }, [iconThemeDocuments]);
  return {
    uiPack: uiPack === 'static' || uiPack === 'codicons' ? uiPack : 'animated',
    filePack: filePack === 'generic' || filePack === 'seti' ? filePack : 'brand',
    uiColorMode: uiColorMode === 'monochrome' || uiColorMode === 'tint' ? uiColorMode : 'inherit',
    fileColorMode:
      fileColorMode === 'monochrome' || fileColorMode === 'tint' ? fileColorMode : 'brand',
    uiTint: typeof uiTint === 'string' && uiTint ? uiTint : '#a3a3a3',
    fileTint: typeof fileTint === 'string' && fileTint ? fileTint : '#a3a3a3',
    size: typeof size === 'number' && size >= 10 && size <= 32 ? size : 16,
    strokeWidth:
      typeof strokeWidth === 'number' && strokeWidth >= 0.5 && strokeWidth <= 4 ? strokeWidth : 2,
    panelMappings: parseIconMappings(panelMappings),
    fileMappings: parseIconMappings(fileMappings),
    customIcons: parseCustomIcons(customIcons),
    variant: resolveIconThemeVariant({ resolvedMode, increaseContrast }),
  };
/** Colour style for a UI icon under the active colour mode. */
export function uiIconColorStyle(
  theme: IconTheme,
  mappingColor?: string,
): { color?: string; filter?: string } {
  if (mappingColor) return { color: mappingColor };
  if (theme.uiColorMode === 'tint') return { color: theme.uiTint };
  if (theme.uiColorMode === 'monochrome') return { filter: 'grayscale(1)' };
  return {};
/** Strangler shim: canonical implementation lives in @dockflow/lib
 * (shell closure enabling explorer components/panel move). Import from
 * '@dockflow/lib/icon-theme' in new code. */
export * from '@dockflow/lib/icon-theme';
