import { parseIconMappings } from '@/lib/icon-pack/parse-icon-mappings';
import { buildIconDefinitions } from './build-icon-definitions';
import type { SerializedVsCodeIconTheme } from './icon-theme-document';

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * Current icon settings → a VS Code product icon theme document.
 * Panel mappings ride in `dockflow.panelMappings` (panel id →
 * definition id for custom icons, verbatim icon name otherwise);
 * preserved font-glyph definitions and `fonts` from an imported
 * theme (e.g. Codicons) are re-emitted verbatim, so the exported
 * theme stays valid in VS Code. Generating a glyph font from SVG
 * definitions is plan decision D2 (dependency approval).
 */
export function serializeVsCodeProductIconTheme(current: {
  customIcons: unknown;
  panelIconMappings: unknown;
  label?: string | undefined;
  preserved?: Record<string, unknown> | undefined;
}): SerializedVsCodeIconTheme {
  const { definitions, svgDefinitions, assets } = buildIconDefinitions(current.customIcons);
  const preserved = current.preserved;
  const dockflowOnly: string[] = [];
  const panelMappings: Record<string, string> = {};
  for (const [panelId, mapping] of Object.entries(parseIconMappings(current.panelIconMappings))) {
    if (mapping.icon.startsWith('custom:') && !mapping.color) {
      panelMappings[panelId] = mapping.icon.slice('custom:'.length);
    } else {
      panelMappings[panelId] = mapping.icon;
      dockflowOnly.push(panelId);
    }
  }

  const document: Record<string, unknown> = { ...(preserved ?? {}) };
  const preservedDefinitions = asRecord(preserved?.iconDefinitions) ?? {};
  document.iconDefinitions = { ...preservedDefinitions, ...definitions };
  if (current.label?.trim()) document.name = current.label.trim();
  const preservedDockflow = asRecord(preserved?.dockflow) ?? {};
  document.dockflow = {
    ...preservedDockflow,
    formatVersion: 1,
    svgDefinitions,
    panelMappings,
  };
  return { document, assets, dockflowOnly: dockflowOnly.sort() };
}
