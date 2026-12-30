import { parseIconMappings } from '@dockflow/lib/icon-pack/parse-icon-mappings';
import { buildIconDefinitions } from '@dockflow/plugin-code/functions/vscode-format/build-icon-definitions';
import {
  buildWoffFont,
  type WoffGlyph,
} from '@dockflow/plugin-code/functions/vscode-format/build-woff-font';
import type { SerializedVsCodeIconTheme } from '@dockflow/plugin-code/functions/vscode-format/icon-theme-document';
import { svgGlyphContours } from '@dockflow/plugin-code/functions/vscode-format/svg-glyph-contours';

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function base64(data: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < data.length; i += 0x8000) {
    binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/**
 * Current icon settings → a VS Code product icon theme document.
 * Panel mappings ride in `dockflow.panelMappings` (panel id →
 * definition id for custom icons, verbatim icon name otherwise);
 * preserved font-glyph definitions and `fonts` from an imported
 * theme (e.g. Codicons) are re-emitted verbatim. Custom SVG icons
 * additionally generate a real glyph font (`dockflow.woff`,
 * deterministic PUA codepoints from U+E000, decision D2) and their
 * definitions become `fontCharacter` entries, so the exported
 * theme is valid in VS Code — the SVG art still travels inline in
 * `dockflow.svgDefinitions` for lossless Dockflow re-import. An
 * SVG a single-colour glyph cannot express keeps its `iconPath`
 * definition and is named in `warnings`.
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
  const warnings: string[] = [];
  const panelMappings: Record<string, string> = {};
  for (const [panelId, mapping] of Object.entries(parseIconMappings(current.panelIconMappings))) {
    if (mapping.icon.startsWith('custom:') && !mapping.color) {
      panelMappings[panelId] = mapping.icon.slice('custom:'.length);
    } else {
      panelMappings[panelId] = mapping.icon;
      dockflowOnly.push(panelId);
    }
  }

  const preservedFonts = Array.isArray(preserved?.fonts) ? preserved.fonts : [];
  const preservedFontIds = new Set(
    preservedFonts
      .map((font) => asRecord(font)?.id)
      .filter((id): id is string => typeof id === 'string'),
  );
  const fontId = preservedFontIds.has('dockflow') ? 'dockflow-generated' : 'dockflow';
  const glyphs: WoffGlyph[] = [];
  const glyphDefinitions: Record<string, { fontCharacter: string; fontId: string }> = {};
  for (const id of Object.keys(svgDefinitions).sort()) {
    const result = svgGlyphContours(svgDefinitions[id] ?? '');
    if ('error' in result) {
      warnings.push(`${id}: ${result.error}; exported as SVG only`);
      continue;
    }
    const codepoint = 0xe000 + glyphs.length;
    glyphs.push({ codepoint, contours: result.contours, advanceWidth: result.advanceWidth });
    glyphDefinitions[id] = {
      fontCharacter: `\\${codepoint.toString(16).toUpperCase()}`,
      fontId,
    };
  }

  const document: Record<string, unknown> = { ...(preserved ?? {}) };
  const preservedDefinitions = asRecord(preserved?.iconDefinitions) ?? {};
  document.iconDefinitions = { ...preservedDefinitions, ...definitions, ...glyphDefinitions };
  if (glyphs.length > 0) {
    const woff = buildWoffFont({ family: 'Dockflow Icons', glyphs });
    assets.push({ path: 'dockflow.woff', text: `data:font/woff;base64,${base64(woff)}` });
    document.fonts = [
      ...preservedFonts,
      {
        id: fontId,
        src: [{ path: './dockflow.woff', format: 'woff' }],
        weight: 'normal',
        style: 'normal',
        size: '100%',
      },
    ];
  }
  if (current.label?.trim()) document.name = current.label.trim();
  const preservedDockflow = asRecord(preserved?.dockflow) ?? {};
  document.dockflow = {
    ...preservedDockflow,
    formatVersion: 1,
    svgDefinitions,
    panelMappings,
  };
  return {
    document,
    assets,
    dockflowOnly: dockflowOnly.sort(),
    warnings: warnings.length ? warnings : undefined,
  };
}
