/**
 * Icon theme resolution (ui-icons.json / file-icons.json layers).
 * Settings keys: appearance.uiIconPack / fileIconPack, colour modes +
 * tints, iconSize, iconStrokeWidth, panelIconMappings (panelId -> icon
 * name or custom:<id>), fileIconMappings (extension or filename -> icon
 * name / brand:<slug> / custom:<id>, optionally {icon,color}), and
 * customIcons ([{id,name,svg}] uploaded SVGs, per account).
 */
import { useSetting } from '@/lib/settings';

export interface CustomIcon {
  id: string;
  name: string;
  svg: string;
}

export interface IconMapping {
  icon: string;
  color?: string | undefined;
}

export interface IconTheme {
  uiPack: 'animated' | 'static';
  filePack: 'brand' | 'generic';
  uiColorMode: 'inherit' | 'monochrome' | 'tint';
  fileColorMode: 'brand' | 'monochrome' | 'tint';
  uiTint: string;
  fileTint: string;
  size: number;
  strokeWidth: number;
  panelMappings: Record<string, IconMapping>;
  fileMappings: Record<string, IconMapping>;
  customIcons: CustomIcon[];
}

function parseMappings(raw: unknown): Record<string, IconMapping> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, IconMapping> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'string' && value) out[key.toLowerCase()] = { icon: value };
    else if (value && typeof value === 'object') {
      const entry = value as Record<string, unknown>;
      if (typeof entry.icon === 'string' && entry.icon) {
        out[key.toLowerCase()] = {
          icon: entry.icon,
          color: typeof entry.color === 'string' ? entry.color : undefined,
        };
      }
    }
  }
  return out;
}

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
}

/** Strip scripts/handlers from an uploaded SVG before it is ever rendered. */
export function sanitizeSvg(svg: string): string {
  return svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son\w+="[^"]*"/gi, '')
    .replace(/\son\w+='[^']*'/gi, '')
    .replace(/href="javascript:[^"]*"/gi, '')
    .slice(0, 64 * 1024);
}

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
  return {
    uiPack: uiPack === 'static' ? 'static' : 'animated',
    filePack: filePack === 'generic' ? 'generic' : 'brand',
    uiColorMode: uiColorMode === 'monochrome' || uiColorMode === 'tint' ? uiColorMode : 'inherit',
    fileColorMode:
      fileColorMode === 'monochrome' || fileColorMode === 'tint' ? fileColorMode : 'brand',
    uiTint: typeof uiTint === 'string' && uiTint ? uiTint : '#7c6cf0',
    fileTint: typeof fileTint === 'string' && fileTint ? fileTint : '#7c6cf0',
    size: typeof size === 'number' && size >= 10 && size <= 32 ? size : 16,
    strokeWidth:
      typeof strokeWidth === 'number' && strokeWidth >= 0.5 && strokeWidth <= 4 ? strokeWidth : 2,
    panelMappings: parseMappings(panelMappings),
    fileMappings: parseMappings(fileMappings),
    customIcons: parseCustomIcons(customIcons),
  };
}

/** Colour style for a UI icon under the active colour mode. */
export function uiIconColorStyle(
  theme: IconTheme,
  mappingColor?: string,
): { color?: string; filter?: string } {
  if (mappingColor) return { color: mappingColor };
  if (theme.uiColorMode === 'tint') return { color: theme.uiTint };
  if (theme.uiColorMode === 'monochrome') return { filter: 'grayscale(1)' };
  return {};
}
