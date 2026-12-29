import { sanitizeSvg } from '@/lib/sanitize-svg';
import type { IconPackDocument, IconPackIcon } from './icon-pack-types';
import { parseIconMappings } from './parse-icon-mappings';

/**
 * The current icon settings as a native pack document, so
 * export → import round-trips through `parseIconPack`/`mergeIconPack`.
 */
export function buildIconPack(current: {
  customIcons: unknown;
  panelIconMappings: unknown;
  fileIconMappings: unknown;
  label?: string | undefined;
}): IconPackDocument {
  const icons: IconPackIcon[] = [];
  if (Array.isArray(current.customIcons)) {
    for (const entry of current.customIcons) {
      if (!entry || typeof entry !== 'object') continue;
      const icon = entry as Record<string, unknown>;
      if (typeof icon.id === 'string' && typeof icon.svg === 'string') {
        icons.push({
          id: icon.id,
          name: typeof icon.name === 'string' ? icon.name : icon.id,
          svg: sanitizeSvg(icon.svg),
        });
      }
    }
  }
  const values = (raw: unknown) => {
    const out: IconPackDocument['panelMappings'] = {};
    for (const [key, mapping] of Object.entries(parseIconMappings(raw))) {
      out[key] = mapping.color ? mapping : mapping.icon;
    }
    return out;
  };
  return {
    format: 'dockflow-icon-pack',
    version: 1,
    label: current.label?.trim() || 'Dockflow icon pack',
    icons,
    panelMappings: values(current.panelIconMappings),
    fileMappings: values(current.fileIconMappings),
  };
}
