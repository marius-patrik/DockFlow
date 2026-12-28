/**
 * Image slice 35 (§1): generators & asset export — pure rules.
 * Layer-name asset syntax, asset planning (dedupe/collisions/stale),
 * Export As / Quick Export settings, declarative pipeline hooks.
 * Server encoding lives in src/server/image-generators.ts.
 */

export type GeneratorFormat = 'png' | 'jpeg' | 'gif' | 'svg';
export type MetadataPolicyName = 'none' | 'copyright' | 'contact' | 'all';
export type ColourSpaceName = 'srgb' | 'adobe-rgb' | 'prophoto' | 'display-p3';

export interface GeneratorCase {
  id: string;
  group: string;
  title: string;
  status: 'handled' | 'partial';
  procedure: string;
}

export const GENERATOR_CASES: GeneratorCase[] = [
  {
    id: 'layer-name-syntax',
    group: 'Generators',
    title:
      'Layer-name syntax: name.png, 200% name.jpg, name.png8, name.jpg-80, folder/name.png, comma-separated assets',
    status: 'handled',
    procedure: 'image.generatorPlan',
  },
  {
    id: 'auto-export',
    group: 'Generators',
    title:
      'Auto-export on change into <doc>-assets (or a custom folder), enable/disable per document',
    status: 'handled',
    procedure: 'image.runGenerators',
  },
  {
    id: 'stale-report',
    group: 'Generators',
    title: 'Stale generated assets reported after renames; user files are never deleted',
    status: 'handled',
    procedure: 'image.runGenerators',
  },
  {
    id: 'pipeline-hooks',
    group: 'Generators',
    title:
      'Generator pipeline hooks (server-side asset pipeline; Adobe binary plugins are status-only)',
    status: 'partial',
    procedure: 'image.generatorHooks',
  },
  {
    id: 'export-layers',
    group: 'Export',
    title: 'Export Layers to Files: prefix, format, trim, ICC, transparency',
    status: 'handled',
    procedure: 'image.exportLayersToFiles',
  },
  {
    id: 'export-artboards',
    group: 'Export',
    title: 'Export Artboards to Files / to PDF',
    status: 'handled',
    procedure: 'image.exportArtboards',
  },
  {
    id: 'export-comps',
    group: 'Export',
    title: 'Layer Comps to Files / to PDF',
    status: 'handled',
    procedure: 'image.exportLayerComps',
  },
  {
    id: 'quick-export',
    group: 'Export',
    title: 'Quick Export as PNG/JPEG with remembered settings and export location preference',
    status: 'handled',
    procedure: 'image.quickExport',
  },
  {
    id: 'export-as-formats',
    group: 'Export',
    title:
      'Export As: PNG/JPEG/GIF formats, scale 0.5x-4x + custom, suffix, per-artboard/per-layer (SVG is status-only, no vectoriser)',
    status: 'partial',
    procedure: 'image.exportAs',
  },
  {
    id: 'export-as-options',
    group: 'Export',
    title:
      'Export As: quality, transparency, matte, metadata policy, colour-space convert + embed profile',
    status: 'handled',
    procedure: 'image.exportAs',
  },
];

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function searchGeneratorCases(query = ''): GeneratorCase[] {
  const needle = fold(query.trim());
  if (!needle) return GENERATOR_CASES;
  return GENERATOR_CASES.filter((item) =>
    fold(`${item.group} ${item.title} ${item.id}`).includes(needle),
  );
}

export function generatorSummary() {
  return {
    cases: GENERATOR_CASES.length,
    handled: GENERATOR_CASES.filter((item) => item.status === 'handled').length,
    partial: GENERATOR_CASES.filter((item) => item.status === 'partial').length,
  };
}

// ---------------------------------------------------------- layer-name syntax

export interface AssetSpec {
  /** Original token as authored in the layer name. */
  raw: string;
  /** Subfolder segments inside the assets folder (may be empty). */
  folder: string;
  baseName: string;
  format: GeneratorFormat;
  extension: string;
  scale: number;
  quality?: number | undefined;
  pngDepth?: 8 | 24 | 32 | undefined;
}

export interface GeneratorDiagnostic {
  layerId?: string | undefined;
  layerName: string;
  token: string;
  code:
    | 'unsupported-format'
    | 'invalid-scale'
    | 'invalid-quality'
    | 'empty-name'
    | 'path-escape'
    | 'duplicate'
    | 'collision';
  message: string;
}

const EXTENSIONS: Record<string, GeneratorFormat> = {
  png: 'png',
  jpg: 'jpeg',
  jpeg: 'jpeg',
  gif: 'gif',
  svg: 'svg',
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Filesystem-safe base name: keeps diacritics, drops path separators
 * and shell/hostile characters, collapses whitespace. */
export function sanitizeExportBase(name: string): string {
  return name
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 120);
}

export function defaultAssetsFolder(documentName: string): string {
  return `${sanitizeExportBase(documentName) || 'document'}-assets`;
}

function parseToken(
  layerName: string,
  token: string,
): { spec?: AssetSpec; diagnostic?: GeneratorDiagnostic } {
  const fail = (code: GeneratorDiagnostic['code'], message: string) => ({
    diagnostic: { layerName, token, code, message },
  });
  let rest = token.trim();
  if (!rest) return {};
  let scale = 1;
  const scalePrefix = rest.match(/^(\d+(?:\.\d+)?)%\s+(.+)$/);
  if (scalePrefix) {
    scale = Number(scalePrefix[1]) / 100;
    rest = scalePrefix[2]!.trim();
    if (!(scale > 0) || scale > 8)
      return fail('invalid-scale', `Scale ${scalePrefix[1]}% is outside 1%-800%`);
  }
  if (rest.startsWith('/') || /^[a-zA-Z]:/.test(rest))
    return fail('path-escape', 'Asset paths must be relative to the assets folder');
  const segments = rest.split('/').map((segment) => segment.trim());
  if (segments.some((segment) => segment === '..' || segment === '.'))
    return fail('path-escape', 'Asset paths must not contain . or .. segments');
  const fileSegment = segments.pop() ?? '';
  const folder = segments.filter(Boolean).map(sanitizeExportBase).join('/');
  const match = fileSegment.match(
    /^(.+?)(?:@(\d+(?:\.\d+)?)x)?\.(png8|png24|png32|png|jpe?g|gif|svg)(?:-(\d{1,3}))?$/i,
  );
  if (!match) {
    // A dotted token that is not a known asset format is a diagnostic;
    // a plain layer name simply is not a generator layer.
    if (/\.[a-z0-9]{2,5}$/i.test(fileSegment))
      return fail('unsupported-format', `Unsupported asset format in "${fileSegment}"`);
    return {};
  }
  const baseName = sanitizeExportBase(match[1]!);
  if (!baseName) return fail('empty-name', 'Asset name is empty before the extension');
  if (match[2]) {
    const suffixScale = Number(match[2]);
    if (!(suffixScale > 0) || suffixScale > 8)
      return fail('invalid-scale', `Scale @${match[2]}x is outside 0.1x-8x`);
    scale = suffixScale;
  }
  const extToken = match[3]!.toLowerCase();
  const pngDepth =
    extToken.startsWith('png') && extToken.length > 3
      ? (Number(extToken.slice(3)) as 8 | 24 | 32)
      : undefined;
  const format = EXTENSIONS[extToken.startsWith('png') ? 'png' : extToken]!;
  let quality: number | undefined;
  if (match[4]) {
    quality = Number(match[4]);
    if (format !== 'jpeg' || quality < 1 || quality > 100)
      return fail('invalid-quality', 'Quality suffix -1..-100 applies to JPEG assets only');
  }
  return {
    spec: {
      raw: token.trim(),
      folder,
      baseName,
      format,
      extension: format === 'jpeg' ? 'jpg' : format,
      scale,
      quality,
      pngDepth,
    },
  };
}

/** Parse one layer name into asset specs + diagnostics. A name with no
 * asset token is an ordinary layer (`isGenerator: false`). */
export function parseLayerAssetName(layerName: string): {
  isGenerator: boolean;
  assets: AssetSpec[];
  diagnostics: GeneratorDiagnostic[];
} {
  const assets: AssetSpec[] = [];
  const diagnostics: GeneratorDiagnostic[] = [];
  for (const token of layerName.split(',')) {
    const parsed = parseToken(layerName, token);
    if (parsed.spec) assets.push(parsed.spec);
    if (parsed.diagnostic) diagnostics.push(parsed.diagnostic);
  }
  return { isGenerator: assets.length > 0, assets, diagnostics };
}

// ------------------------------------------------------------------- planning

export interface PlannedAsset extends AssetSpec {
  layerId: string;
  layerName: string;
  relativePath: string;
  conflictWith?: string | undefined;
}

export interface GeneratorPlan {
  assets: PlannedAsset[];
  diagnostics: GeneratorDiagnostic[];
  generatorLayers: number;
}

export function assetRelativePath(spec: AssetSpec, suffix = ''): string {
  const file = `${spec.baseName}${suffix}.${spec.extension}`;
  return spec.folder ? `${spec.folder}/${file}` : file;
}

/** Plan every generator asset in a document: exact duplicates are
 * dropped with a diagnostic, case-insensitive path collisions keep
 * both entries flagged `conflictWith` so the runner reports them
 * instead of overwriting. */
export function planGeneratorAssets(
  layers: { id: string; name: string; visible?: boolean | undefined }[],
  options: { includeHidden?: boolean | undefined } = {},
): GeneratorPlan {
  const assets: PlannedAsset[] = [];
  const diagnostics: GeneratorDiagnostic[] = [];
  const seen = new Map<string, PlannedAsset>();
  let generatorLayers = 0;
  for (const layer of layers) {
    if (layer.visible === false && !options.includeHidden) continue;
    const parsed = parseLayerAssetName(layer.name);
    if (parsed.isGenerator) generatorLayers += 1;
    for (const diagnostic of parsed.diagnostics)
      diagnostics.push({ ...diagnostic, layerId: layer.id });
    for (const spec of parsed.assets) {
      const relativePath = assetRelativePath(spec);
      const key = relativePath.toLowerCase();
      const existing = seen.get(key);
      if (existing && existing.layerId === layer.id) {
        diagnostics.push({
          layerId: layer.id,
          layerName: layer.name,
          token: spec.raw,
          code: 'duplicate',
          message: `Duplicate asset ${relativePath} on the same layer`,
        });
        continue;
      }
      const planned: PlannedAsset = {
        ...spec,
        layerId: layer.id,
        layerName: layer.name,
        relativePath,
      };
      if (existing) {
        planned.conflictWith = existing.layerName;
        existing.conflictWith = layer.name;
        diagnostics.push({
          layerId: layer.id,
          layerName: layer.name,
          token: spec.raw,
          code: 'collision',
          message: `${relativePath} is also generated by layer "${existing.layerName}"`,
        });
      } else {
        seen.set(key, planned);
      }
      assets.push(planned);
    }
  }
  return { assets, diagnostics, generatorLayers };
}

/** Previously generated paths that the current plan no longer
 * produces. Report-only: callers never delete these automatically. */
export function staleAssets(previousPaths: string[], plannedPaths: string[]): string[] {
  const planned = new Set(plannedPaths.map((path) => path.toLowerCase()));
  return previousPaths.filter((path) => !planned.has(path.toLowerCase()));
}

// ------------------------------------------------------------- export settings

export interface ExportSettings {
  format: GeneratorFormat;
  scale: number;
  suffix: string;
  quality: number;
  transparency: boolean;
  matte: string;
  metadata: MetadataPolicyName;
  colourSpace: ColourSpaceName;
  embedProfile: boolean;
  trim: boolean;
  prefix: string;
}

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  format: 'png',
  scale: 1,
  suffix: '',
  quality: 90,
  transparency: true,
  matte: '#ffffff',
  metadata: 'copyright',
  colourSpace: 'srgb',
  embedProfile: true,
  trim: false,
  prefix: '',
};

export const EXPORT_SCALE_PRESETS = [0.5, 0.75, 1, 1.5, 2, 3, 4];

const MATTE_RE = /^#[0-9a-f]{6}$/i;

export function normalizeExportSettings(
  input: Partial<ExportSettings> | undefined,
): ExportSettings {
  const raw = input ?? {};
  const format = (['png', 'jpeg', 'gif', 'svg'] as const).includes(raw.format as never)
    ? (raw.format as GeneratorFormat)
    : DEFAULT_EXPORT_SETTINGS.format;
  return {
    format,
    scale: clamp(Number.isFinite(raw.scale) ? Number(raw.scale) : 1, 0.1, 8),
    suffix: sanitizeExportBase(raw.suffix ?? ''),
    quality: Math.round(clamp(Number.isFinite(raw.quality) ? Number(raw.quality) : 90, 1, 100)),
    transparency: raw.transparency !== false,
    matte: raw.matte && MATTE_RE.test(raw.matte) ? raw.matte.toLowerCase() : '#ffffff',
    metadata: (['none', 'copyright', 'contact', 'all'] as const).includes(raw.metadata as never)
      ? (raw.metadata as MetadataPolicyName)
      : DEFAULT_EXPORT_SETTINGS.metadata,
    colourSpace: (['srgb', 'adobe-rgb', 'prophoto', 'display-p3'] as const).includes(
      raw.colourSpace as never,
    )
      ? (raw.colourSpace as ColourSpaceName)
      : 'srgb',
    embedProfile: raw.embedProfile !== false,
    trim: raw.trim === true,
    prefix: sanitizeExportBase(raw.prefix ?? ''),
  };
}

export function diffExportSettings(
  before: ExportSettings,
  after: ExportSettings,
): (keyof ExportSettings)[] {
  return (Object.keys(before) as (keyof ExportSettings)[]).filter(
    (key) => before[key] !== after[key],
  );
}

export function exportFileName(baseName: string, settings: ExportSettings): string {
  const extension = settings.format === 'jpeg' ? 'jpg' : settings.format;
  return `${settings.prefix}${sanitizeExportBase(baseName) || 'export'}${settings.suffix}.${extension}`;
}

// ------------------------------------------------------------ pipeline hooks

export type GeneratorHookStage = 'before-encode' | 'after-encode';
export type GeneratorHookAction =
  'set-quality' | 'set-scale' | 'add-suffix' | 'strip-metadata' | 'embed-profile' | 'skip-format';

export interface GeneratorHook {
  id: string;
  name: string;
  stage: GeneratorHookStage;
  action: GeneratorHookAction;
  value?: string | undefined;
  enabled: boolean;
}

const HOOK_ACTIONS: GeneratorHookAction[] = [
  'set-quality',
  'set-scale',
  'add-suffix',
  'strip-metadata',
  'embed-profile',
  'skip-format',
];

/** Validate a declarative hook descriptor; returns null for junk so
 * persisted/imported hooks can never break a generator run. */
export function normalizeGeneratorHook(input: unknown): GeneratorHook | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (raw.stage !== 'before-encode' && raw.stage !== 'after-encode') return null;
  if (!HOOK_ACTIONS.includes(raw.action as GeneratorHookAction)) return null;
  return {
    id: raw.id.slice(0, 64),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.slice(0, 100) : raw.id,
    stage: raw.stage,
    action: raw.action as GeneratorHookAction,
    value: typeof raw.value === 'string' ? raw.value.slice(0, 100) : undefined,
    enabled: raw.enabled !== false,
  };
}

/** Apply enabled before-encode hooks to export settings for one
 * format. Returns null when a hook skips the format entirely. */
export function applyGeneratorHooks(
  settings: ExportSettings,
  hooks: GeneratorHook[],
): ExportSettings | null {
  let next = { ...settings };
  for (const hook of hooks) {
    if (!hook.enabled || hook.stage !== 'before-encode') continue;
    if (hook.action === 'skip-format' && hook.value === next.format) return null;
    if (hook.action === 'set-quality' && hook.value)
      next = { ...next, quality: Math.round(clamp(Number(hook.value) || next.quality, 1, 100)) };
    if (hook.action === 'set-scale' && hook.value)
      next = { ...next, scale: clamp(Number(hook.value) || next.scale, 0.1, 8) };
    if (hook.action === 'add-suffix' && hook.value)
      next = { ...next, suffix: `${next.suffix}${sanitizeExportBase(hook.value)}` };
    if (hook.action === 'strip-metadata') next = { ...next, metadata: 'none' };
    if (hook.action === 'embed-profile') next = { ...next, embedProfile: true };
  }
  return next;
}
