import { ensureIconThemeFonts } from '@dockflow/lib/vscode-format/ensure-icon-theme-fonts';
import { useEffect } from 'react';
import { parseIconMappings } from '@/lib/icon-pack/parse-icon-mappings';
import { useSetting } from '@/lib/use-setting';
import type { IconTheme } from './icon-theme';
import { parseCustomIcons } from './parse-custom-icons';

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
  const colourMode = useSetting<string>('appearance.theme');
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
    variant: colourMode === 'light' ? 'light' : null,
  };
}
