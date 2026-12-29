import { sanitizeSvg } from '@/lib/sanitize-svg';
import type {
  IconPackFile,
  IconPackIcon,
  IconPackMapping,
  ParsedIconPack,
} from './icon-pack-types';
import { parseIconMappings } from './parse-icon-mappings';
import { PRODUCT_ICON_PANELS } from './product-icon-panels';
import { slugifyIconId } from './slugify-icon-id';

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

/** Selected SVG files indexed by relative path and by basename. */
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
  // Theme paths are relative to the theme file (`./icons/ts.svg`); the
  // picker may hand us paths rooted elsewhere, so accept a suffix match.
  for (const [path, text] of index) {
    if (path.endsWith(`/${wanted}`) || wanted.endsWith(`/${path}`)) return text;
  }
  return undefined;
}

function collectIcons(
  entries: { id: string; name: string; svg: string }[],
  skipped: string[],
): IconPackIcon[] {
  const byId = new Map<string, IconPackIcon>();
  for (const entry of entries) {
    const id = slugifyIconId(entry.id);
    if (!id || !entry.svg.includes('<svg')) {
      skipped.push(`${entry.id || '(unnamed)'}: not an SVG icon`);
      continue;
    }
    byId.set(id, { id, name: entry.name || id, svg: sanitizeSvg(entry.svg) });
  }
  const icons = [...byId.values()];
  if (icons.length > MAX_ICONS) {
    skipped.push(`${icons.length - MAX_ICONS} icons over the ${MAX_ICONS} pack limit`);
    return icons.slice(0, MAX_ICONS);
  }
  return icons;
}

function parseNativePack(doc: Record<string, unknown>, fileName: string): ParsedIconPack {
  const skipped: string[] = [];
  const rawIcons = Array.isArray(doc.icons) ? doc.icons : [];
  const icons = collectIcons(
    rawIcons.flatMap((entry) => {
      const record = asRecord(entry);
      if (!record || typeof record.svg !== 'string') return [];
      return [
        {
          id: typeof record.id === 'string' ? record.id : '',
          name: typeof record.name === 'string' ? record.name : '',
          svg: record.svg,
        },
      ];
    }),
    skipped,
  );
  return {
    label:
      typeof doc.label === 'string' && doc.label.trim()
        ? doc.label.trim()
        : baseName(fileName).replace(/\.json$/, ''),
    source: 'dockflow',
    icons,
    panelMappings: parseIconMappings(doc.panelMappings),
    fileMappings: parseIconMappings(doc.fileMappings),
    skipped,
  };
}

function parseVsCodeTheme(
  doc: Record<string, unknown>,
  fileName: string,
  files: IconPackFile[],
): ParsedIconPack {
  const skipped: string[] = [];
  const index = svgIndex(files);
  const definitions = asRecord(doc.iconDefinitions) ?? {};
  const entries: { id: string; name: string; svg: string }[] = [];
  /** Definition id (as written in the theme) → imported custom icon id. */
  const imported = new Map<string, string>();
  for (const [definitionId, raw] of Object.entries(definitions)) {
    const definition = asRecord(raw);
    const iconPath = definition?.iconPath;
    if (typeof iconPath === 'string' && iconPath) {
      const svg = resolveIconPath(iconPath, index);
      if (svg) {
        entries.push({ id: definitionId, name: definitionId, svg });
        imported.set(definitionId, slugifyIconId(definitionId));
      } else {
        skipped.push(`${definitionId}: ${iconPath} was not selected`);
      }
    } else if (typeof definition?.fontCharacter === 'string') {
      skipped.push(`${definitionId}: font glyph (theme font is not embedded)`);
    } else {
      skipped.push(`${definitionId}: no iconPath`);
    }
  }
  const icons = collectIcons(entries, skipped);
  const iconIds = new Set(icons.map((icon) => icon.id));
  const mappingFor = (definitionId: unknown): IconPackMapping | undefined => {
    if (typeof definitionId !== 'string') return undefined;
    const id = imported.get(definitionId);
    return id && iconIds.has(id) ? { icon: `custom:${id}` } : undefined;
  };

  const isFileTheme = [
    'fileExtensions',
    'fileNames',
    'folderNames',
    'folderNamesExpanded',
    'file',
    'folder',
    'folderExpanded',
  ].some((key) => key in doc);

  const fileMappings: Record<string, IconPackMapping> = {};
  const panelMappings: Record<string, IconPackMapping> = {};
  if (isFileTheme) {
    const addTable = (raw: unknown, keyFor: (key: string) => string) => {
      const table = asRecord(raw);
      if (!table) return;
      for (const [key, definitionId] of Object.entries(table)) {
        const mapping = mappingFor(definitionId);
        if (mapping) fileMappings[keyFor(key)] = mapping;
      }
    };
    addTable(doc.fileExtensions, (key) => key.replace(/^\./, '').toLowerCase());
    addTable(doc.fileNames, (key) => key.toLowerCase());
    addTable(doc.folderNames, (key) => `folder:${key.toLowerCase()}`);
    addTable(doc.folderNamesExpanded, (key) => `folder-open:${key.toLowerCase()}`);
    const generic: [string, string][] = [
      ['file', 'file'],
      ['folder', 'folder'],
      ['folderExpanded', 'folder-open'],
      ['rootFolder', 'folder'],
      ['rootFolderExpanded', 'folder-open'],
    ];
    for (const [themeKey, mappingKey] of generic) {
      const mapping = mappingFor(doc[themeKey]);
      // rootFolder only fills the generic slot when folder is unset.
      if (mapping && !fileMappings[mappingKey]) fileMappings[mappingKey] = mapping;
    }
    const languageIds = asRecord(doc.languageIds);
    if (languageIds && Object.keys(languageIds).length > 0) {
      skipped.push(
        `${Object.keys(languageIds).length} languageId mappings (no Dockflow key space)`,
      );
    }
  } else {
    for (const [definitionId, panelId] of Object.entries(PRODUCT_ICON_PANELS)) {
      const mapping = mappingFor(definitionId);
      if (mapping && !panelMappings[panelId]) panelMappings[panelId] = mapping;
    }
  }

  return {
    label:
      typeof doc.name === 'string' && doc.name.trim()
        ? doc.name.trim()
        : baseName(fileName).replace(/\.json$/, ''),
    source: isFileTheme ? 'vscode-file' : 'vscode-product',
    icons,
    panelMappings,
    fileMappings,
    skipped,
  };
}

/**
 * Parse an icon pack from the files the user selected: one JSON document
 * (Dockflow native pack, VS Code file icon theme, or VS Code product
 * icon theme) plus, for VS Code themes, the SVG files it references.
 * Returns null when no selected JSON is a recognisable pack.
 */
export function parseIconPack(files: IconPackFile[]): ParsedIconPack | null {
  for (const file of files) {
    if (!/\.json$/i.test(file.name)) continue;
    let doc: Record<string, unknown> | null;
    try {
      doc = asRecord(JSON.parse(file.text));
    } catch {
      continue;
    }
    if (!doc) continue;
    if (doc.format === 'dockflow-icon-pack') return parseNativePack(doc, file.name);
    if (asRecord(doc.iconDefinitions)) return parseVsCodeTheme(doc, file.name, files);
  }
  return null;
}
