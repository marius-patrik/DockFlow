import { parseIconMappings } from '@dockflow/lib/icon-pack/parse-icon-mappings';
import { buildIconDefinitions } from '@dockflow/plugin-code/functions/vscode-format/build-icon-definitions';
import type { SerializedVsCodeIconTheme } from '@dockflow/plugin-code/functions/vscode-format/icon-theme-document';

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

const GENERIC: Record<string, string> = {
  file: 'file',
  folder: 'folder',
  'folder-open': 'folderExpanded',
  'root-folder': 'rootFolder',
  'root-folder-open': 'rootFolderExpanded',
};

const PREFIX_TABLES: [string, string][] = [
  ['language:', 'languageIds'],
  ['folder-open:', 'folderNamesExpanded'],
  ['folder:', 'folderNames'],
  ['root-folder-open:', 'rootFolderNamesExpanded'],
  ['root-folder:', 'rootFolderNames'],
];

/** Compound extensions VS Code keys by extension, not filename. */
const COMPOUND_EXTENSIONS = new Set([
  'd.ts',
  'd.mts',
  'd.cts',
  'spec.ts',
  'test.ts',
  'spec.js',
  'test.js',
  'module.css',
  'module.scss',
]);

const FILENAME_KEYS = new Set([
  'dockerfile',
  'makefile',
  'license',
  'licence',
  'readme',
  'gemfile',
  'rakefile',
  'procfile',
  'vagrantfile',
  'brewfile',
  'justfile',
  'cmakelists.txt',
]);

/**
 * Which VS Code table a bare mapping key belongs to. The preserved
 * imported document is the authority (round-trip identity); the
 * heuristic only classifies hand-made mappings.
 */
function tableForBareKey(
  key: string,
  preserved: Record<string, unknown> | undefined,
): 'fileExtensions' | 'fileNames' {
  const extensions = asRecord(preserved?.fileExtensions);
  const names = asRecord(preserved?.fileNames);
  if (extensions && (key in extensions || `.${key}` in extensions)) {
    return 'fileExtensions';
  }
  if (names && key in names) return 'fileNames';
  if (key.startsWith('.') || key.includes('/') || FILENAME_KEYS.has(key)) {
    return 'fileNames';
  }
  if (!key.includes('.') || COMPOUND_EXTENSIONS.has(key)) return 'fileExtensions';
  return 'fileNames';
}

/**
 * Current icon settings → a VS Code file icon theme document.
 * `custom:<id>` mappings become native tables; mappings VS Code
 * cannot express (brand/lucide names, colours) ride in
 * `dockflow.fileMappings` and are named in the report. Unknown keys
 * and font-glyph definitions from the preserved imported document
 * are re-emitted verbatim; generated tables replace preserved ones
 * so deleted mappings stay deleted.
 */
export function serializeVsCodeFileIconTheme(current: {
  customIcons: unknown;
  fileIconMappings: unknown;
  label?: string | undefined;
  preserved?: Record<string, unknown> | undefined;
}): SerializedVsCodeIconTheme {
  const { definitions, svgDefinitions, assets } = buildIconDefinitions(current.customIcons);
  const preserved = current.preserved;
  const dockflowOnly: string[] = [];
  const dockflowMappings: Record<string, string> = {};

  type Tables = Record<string, Record<string, string>>;
  const buildTables = (
    entries: [string, { icon: string; color?: string | undefined }][],
  ): { tables: Tables; generic: Record<string, string> } => {
    const tables: Tables = {};
    const generic: Record<string, string> = {};
    const put = (table: string, key: string, definitionId: string) => {
      tables[table] ??= {};
      tables[table][key] = definitionId;
    };
    for (const [key, mapping] of entries) {
      if (!mapping.icon.startsWith('custom:') || mapping.color) {
        dockflowMappings[key] = mapping.icon;
        dockflowOnly.push(key);
        continue;
      }
      const definitionId = mapping.icon.slice('custom:'.length);
      const genericKey = GENERIC[key];
      if (genericKey) {
        generic[genericKey] = definitionId;
        continue;
      }
      const prefix = PREFIX_TABLES.find(([p]) => key.startsWith(p));
      if (prefix) {
        put(prefix[1], key.slice(prefix[0].length), definitionId);
        continue;
      }
      put(tableForBareKey(key, preserved), key, definitionId);
    }
    return { tables, generic };
  };

  const mappings = parseIconMappings(current.fileIconMappings);
  const base: [string, { icon: string; color?: string | undefined }][] = [];
  const variants: Record<string, [string, { icon: string; color?: string | undefined }][]> = {
    light: [],
    highContrast: [],
  };
  for (const [key, mapping] of Object.entries(mappings)) {
    if (key.startsWith('light:')) variants.light?.push([key.slice(6), mapping]);
    else if (key.startsWith('highcontrast:')) {
      variants.highContrast?.push([key.slice('highcontrast:'.length), mapping]);
    } else base.push([key, mapping]);
  }

  const document: Record<string, unknown> = { ...(preserved ?? {}) };
  // Generated tables replace preserved ones wholesale.
  for (const key of [
    'fileExtensions',
    'fileNames',
    'languageIds',
    'folderNames',
    'folderNamesExpanded',
    'rootFolderNames',
    'rootFolderNamesExpanded',
    'file',
    'folder',
    'folderExpanded',
    'rootFolder',
    'rootFolderExpanded',
    'light',
    'highContrast',
  ]) {
    delete document[key];
  }
  const { tables, generic } = buildTables(base);
  Object.assign(document, tables, generic);
  for (const [variant, entries] of Object.entries(variants)) {
    if (!entries || entries.length === 0) continue;
    const built = buildTables(entries);
    document[variant] = { ...built.tables, ...built.generic };
  }

  const preservedDefinitions = asRecord(preserved?.iconDefinitions) ?? {};
  document.iconDefinitions = { ...preservedDefinitions, ...definitions };
  if (current.label?.trim()) document.name = current.label.trim();
  const preservedDockflow = asRecord(preserved?.dockflow) ?? {};
  document.dockflow = {
    ...preservedDockflow,
    formatVersion: 1,
    svgDefinitions,
    ...(Object.keys(dockflowMappings).length > 0
      ? { fileMappings: dockflowMappings }
      : { fileMappings: undefined }),
  };
  if ((document.dockflow as Record<string, unknown>).fileMappings === undefined) {
    delete (document.dockflow as Record<string, unknown>).fileMappings;
  }
  return { document, assets, dockflowOnly: dockflowOnly.sort() };
}
