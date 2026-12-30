import type {
  IconPackFile,
  IconPackIcon,
  IconPackMapping,
} from '@dockflow/lib/icon-pack/icon-pack-types';
import { PRODUCT_ICON_PANELS } from '@dockflow/lib/icon-pack/product-icon-panels';
import { slugifyIconId } from '@dockflow/lib/icon-pack/slugify-icon-id';
import { sanitizeSvg } from '@dockflow/lib/sanitize-svg';
import { fontGlyphIcon } from '@dockflow/plugin-code/functions/vscode-format/font-glyph-icon';
import type {
  ParsedVsCodeIconTheme,
  VsCodeIconThemeKind,
} from '@dockflow/plugin-code/functions/vscode-format/icon-theme-document';

const MAX_ICONS = 512;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function normalisePath(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase();
}

function baseName(path: string): string {
  return normalisePath(path).split('/').pop() ?? '';
}

function svgIndex(files: IconPackFile[]): Map<string, string> {
  const index = new Map<string, string>();
  for (const file of files) {
    if (!/\.svg$/i.test(file.name) || !file.text.includes('<svg')) continue;
    index.set(normalisePath(file.name), file.text);
    if (!index.has(baseName(file.name))) index.set(baseName(file.name), file.text);
  }
  return index;
}

function resolveIconPath(iconPath: string, index: Map<string, string>): string | undefined {
  const wanted = normalisePath(iconPath);
  const direct = index.get(wanted) ?? index.get(baseName(wanted));
  if (direct) return direct;
  for (const [path, text] of index) {
    if (path.endsWith(`/${wanted}`) || wanted.endsWith(`/${path}`)) return text;
  }
  return undefined;
}

/** File-theme tables → Dockflow mapping-key prefixes (plan §1). */
const FILE_TABLES: [string, (key: string) => string][] = [
  ['fileExtensions', (key) => key.replace(/^\./, '').toLowerCase()],
  ['fileNames', (key) => key.toLowerCase()],
  ['languageIds', (key) => `language:${key.toLowerCase()}`],
  ['folderNames', (key) => `folder:${key.toLowerCase()}`],
  ['folderNamesExpanded', (key) => `folder-open:${key.toLowerCase()}`],
  ['rootFolderNames', (key) => `root-folder:${key.toLowerCase()}`],
  ['rootFolderNamesExpanded', (key) => `root-folder-open:${key.toLowerCase()}`],
];

const GENERIC_KEYS: [string, string][] = [
  ['file', 'file'],
  ['folder', 'folder'],
  ['folderExpanded', 'folder-open'],
  ['rootFolder', 'root-folder'],
  ['rootFolderExpanded', 'root-folder-open'],
];

interface ThemeFont {
  id: string;
  src: { path: string; format?: string | undefined }[];
  weight?: string | undefined;
  style?: string | undefined;
  size?: string | undefined;
}

function themeFonts(doc: Record<string, unknown>): ThemeFont[] {
  if (!Array.isArray(doc.fonts)) return [];
  const fonts: ThemeFont[] = [];
  for (const raw of doc.fonts) {
    const font = asRecord(raw);
    if (!font || typeof font.id !== 'string' || !Array.isArray(font.src)) continue;
    const src = font.src.flatMap((entry) => {
      const record = asRecord(entry);
      return record && typeof record.path === 'string'
        ? [
            {
              path: record.path,
              format: typeof record.format === 'string' ? record.format : undefined,
            },
          ]
        : [];
    });
    if (src.length === 0) continue;
    fonts.push({
      id: font.id,
      src,
      weight: typeof font.weight === 'string' ? font.weight : undefined,
      style: typeof font.style === 'string' ? font.style : undefined,
      size: typeof font.size === 'string' ? font.size : undefined,
    });
  }
  return fonts;
}

/** Embedded font data URI: inline in the theme, or a selected font file. */
function fontDataUri(
  font: ThemeFont,
  files: IconPackFile[],
  stored: Record<string, unknown>,
): string | undefined {
  const embedded = stored[font.id];
  if (typeof embedded === 'string' && embedded.startsWith('data:font/')) return embedded;
  for (const { path } of font.src) {
    if (path.startsWith('data:font/')) return path;
    const wanted = normalisePath(path);
    const file = files.find(
      (entry) =>
        entry.text.startsWith('data:font/') &&
        (normalisePath(entry.name) === wanted || baseName(entry.name) === baseName(wanted)),
    );
    if (file) return file.text;
  }
  return undefined;
}

/**
 * Parse a VS Code file or product icon theme document. The document
 * itself is preserved verbatim for lossless re-export; renderable SVG
 * definitions become custom icons and every mapping table (including
 * `languageIds`, root-folder and `light`/`highContrast` variants,
 * keyed `light:`/`highcontrast:`) becomes Dockflow mappings. Font
 * glyph definitions render as embedded-font SVG icons when their
 * theme font is selected (or inline as a data URI); glyphs without
 * their font and missing assets are reported and kept in the
 * document, never silently dropped.
 */
export function parseVsCodeIconTheme(
  doc: Record<string, unknown>,
  fileName: string,
  files: IconPackFile[],
): ParsedVsCodeIconTheme {
  const skipped: string[] = [];
  const preserved: string[] = [];
  const missingAssets: string[] = [];
  const index = svgIndex(files);
  const definitions = asRecord(doc.iconDefinitions) ?? {};
  const fonts = themeFonts(doc);
  const fontFaces: Record<string, string> = {};
  const dockflow = asRecord(doc.dockflow) ?? {};
  const svgDefinitions = asRecord(dockflow.svgDefinitions) ?? {};

  const byId = new Map<string, IconPackIcon>();
  /** Definition id (as written) → imported custom icon id. */
  const imported = new Map<string, string>();
  const addIcon = (definitionId: string, svg: string) => {
    const id = slugifyIconId(definitionId);
    if (!id || !svg.includes('<svg')) {
      skipped.push(`${definitionId || '(unnamed)'}: not an SVG icon`);
      return;
    }
    byId.set(id, { id, name: definitionId, svg: sanitizeSvg(svg) });
    imported.set(definitionId, id);
  };

  for (const [definitionId, raw] of Object.entries(definitions)) {
    const definition = asRecord(raw);
    const inline = svgDefinitions[definitionId];
    if (typeof inline === 'string' && inline.includes('<svg')) {
      addIcon(definitionId, inline);
      continue;
    }
    const iconPath = definition?.iconPath;
    if (typeof iconPath === 'string' && iconPath) {
      const svg = resolveIconPath(iconPath, index);
      if (svg) addIcon(definitionId, svg);
      else {
        missingAssets.push(iconPath);
        skipped.push(`${definitionId}: ${iconPath} was not selected (definition preserved)`);
      }
    } else if (typeof definition?.fontCharacter === 'string') {
      const fontId = typeof definition.fontId === 'string' ? definition.fontId : undefined;
      const font =
        fonts.find((entry) => entry.id === fontId) ?? (fonts.length === 1 ? fonts[0] : undefined);
      const dataUri = font
        ? fontDataUri(font, files, asRecord(dockflow.fontFaces) ?? {})
        : undefined;
      const glyph =
        font && dataUri
          ? fontGlyphIcon({
              fontCharacter: definition.fontCharacter,
              fontId: font.id,
              fontColor:
                typeof definition.fontColor === 'string' ? definition.fontColor : undefined,
              fontSize: typeof definition.fontSize === 'string' ? definition.fontSize : font.size,
              fontWeight: font.weight,
              fontStyle: font.style,
            })
          : null;
      if (glyph && font && dataUri) {
        fontFaces[font.id] = dataUri;
        addIcon(definitionId, glyph);
      } else preserved.push(`${definitionId}: font glyph preserved in the theme document`);
    } else {
      skipped.push(`${definitionId}: no iconPath`);
    }
  }
  // Dockflow-only SVG definitions with no VS Code definition entry.
  for (const [definitionId, svg] of Object.entries(svgDefinitions)) {
    if (!(definitionId in definitions) && typeof svg === 'string') {
      addIcon(definitionId, svg);
    }
  }

  let icons = [...byId.values()];
  if (icons.length > MAX_ICONS) {
    skipped.push(`${icons.length - MAX_ICONS} icons over the ${MAX_ICONS} pack limit`);
    icons = icons.slice(0, MAX_ICONS);
  }
  const iconIds = new Set(icons.map((icon) => icon.id));
  const mappingFor = (definitionId: unknown): IconPackMapping | undefined => {
    if (typeof definitionId !== 'string') return undefined;
    const id = imported.get(definitionId);
    return id && iconIds.has(id) ? { icon: `custom:${id}` } : undefined;
  };

  const isFileTheme = [
    ...FILE_TABLES.map(([key]) => key),
    'file',
    'folder',
    'folderExpanded',
    'rootFolder',
    'rootFolderExpanded',
    'hidesExplorerArrows',
  ].some((key) => key in doc);
  const kind: VsCodeIconThemeKind = isFileTheme ? 'file' : 'product';

  const fileMappings: Record<string, IconPackMapping> = {};
  const panelMappings: Record<string, IconPackMapping> = {};

  const addFileTables = (source: Record<string, unknown>, prefix: string) => {
    for (const [tableKey, keyFor] of FILE_TABLES) {
      const table = asRecord(source[tableKey]);
      if (!table) continue;
      for (const [key, definitionId] of Object.entries(table)) {
        const mapping = mappingFor(definitionId);
        if (mapping) fileMappings[`${prefix}${keyFor(key)}`] = mapping;
      }
    }
    for (const [themeKey, mappingKey] of GENERIC_KEYS) {
      const mapping = mappingFor(source[themeKey]);
      if (mapping) fileMappings[`${prefix}${mappingKey}`] = mapping;
    }
  };

  if (isFileTheme) {
    addFileTables(doc, '');
    for (const variant of ['light', 'highContrast'] as const) {
      const sub = asRecord(doc[variant]);
      if (sub) addFileTables(sub, `${variant.toLowerCase()}:`);
    }
    if (doc.hidesExplorerArrows === true) {
      preserved.push('hidesExplorerArrows applied in the explorer tree');
    }
    // Dockflow-only mappings from our own export round-trip verbatim.
    const extra = asRecord(dockflow.fileMappings);
    if (extra) {
      for (const [key, value] of Object.entries(extra)) {
        if (typeof value === 'string' && value) {
          fileMappings[key.toLowerCase()] = { icon: value };
        }
      }
    }
  } else {
    for (const [definitionId, panelId] of Object.entries(PRODUCT_ICON_PANELS)) {
      const mapping = mappingFor(definitionId);
      if (mapping && !panelMappings[panelId]) panelMappings[panelId] = mapping;
    }
    const extra = asRecord(dockflow.panelMappings);
    if (extra) {
      for (const [panelId, value] of Object.entries(extra)) {
        if (typeof value !== 'string' || !value) continue;
        const mapping = mappingFor(value);
        panelMappings[panelId.toLowerCase()] = mapping ?? { icon: value };
      }
    }
  }
  if (Array.isArray(doc.fonts) && doc.fonts.length > 0) {
    preserved.push(`${doc.fonts.length} theme font(s) preserved in the theme document`);
  }

  const document =
    Object.keys(fontFaces).length > 0 ? { ...doc, dockflow: { ...dockflow, fontFaces } } : doc;
  return {
    kind,
    label:
      typeof doc.name === 'string' && doc.name.trim()
        ? doc.name.trim()
        : baseName(fileName).replace(/\.json$/, ''),
    icons,
    panelMappings,
    fileMappings,
    document,
    missingAssets,
    preserved,
    skipped,
  };
}
