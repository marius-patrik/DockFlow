import {
  parseVsCodeIconThemeDocuments,
  type VsCodeIconThemeDocuments,
} from '@dockflow/plugin-code/functions/vscode-format/icon-theme-document';
import type { IconPackMapping, ParsedIconPack } from './icon-pack-types';
import { parseIconMappings } from './parse-icon-mappings';

export type IconSettingsPatch = {
  'appearance.customIcons': { id: string; name: string; svg: string }[];
  'appearance.panelIconMappings': Record<string, string | IconPackMapping>;
  'appearance.fileIconMappings': Record<string, string | IconPackMapping>;
  'appearance.vscodeIconThemeDocuments': VsCodeIconThemeDocuments;
};

function mappingValues(
  mappings: Record<string, IconPackMapping>,
): Record<string, string | IconPackMapping> {
  const out: Record<string, string | IconPackMapping> = {};
  for (const [key, mapping] of Object.entries(mappings)) {
    out[key] = mapping.color ? mapping : mapping.icon;
  }
  return out;
}

/**
 * Merge a parsed pack over the current icon settings: imported icons
 * replace same-id custom icons, imported mappings replace same-key
 * mappings, everything else is untouched. Junk in the current values
 * is dropped by the same parsers that read them at render time.
 */
export function mergeIconPack(
  current: {
    customIcons: unknown;
    panelIconMappings: unknown;
    fileIconMappings: unknown;
    vscodeIconThemeDocuments?: unknown;
  },
  pack: ParsedIconPack,
): IconSettingsPatch {
  const icons = new Map<string, { id: string; name: string; svg: string }>();
  if (Array.isArray(current.customIcons)) {
    for (const entry of current.customIcons) {
      if (!entry || typeof entry !== 'object') continue;
      const icon = entry as Record<string, unknown>;
      if (typeof icon.id === 'string' && typeof icon.svg === 'string') {
        icons.set(icon.id, {
          id: icon.id,
          name: typeof icon.name === 'string' ? icon.name : icon.id,
          svg: icon.svg,
        });
      }
    }
  }
  for (const icon of pack.icons) icons.set(icon.id, icon);
  const documents = parseVsCodeIconThemeDocuments(current.vscodeIconThemeDocuments);
  if (pack.document && pack.source !== 'dockflow') {
    documents[pack.source === 'vscode-file' ? 'file' : 'product'] = pack.document;
  }
  return {
    'appearance.customIcons': [...icons.values()],
    'appearance.panelIconMappings': mappingValues({
      ...parseIconMappings(current.panelIconMappings),
      ...pack.panelMappings,
    }),
    'appearance.fileIconMappings': mappingValues({
      ...parseIconMappings(current.fileIconMappings),
      ...pack.fileMappings,
    }),
    'appearance.vscodeIconThemeDocuments': documents,
  };
}
