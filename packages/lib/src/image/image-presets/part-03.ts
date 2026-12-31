/** Part 3 of 4 — split from ../image-presets.ts; entry re-exports all parts. */
import {
  PRESET_CONTENT_TYPES,
  type PresetContentItem,
  type PresetContentType,
  slug,
} from '@dockflow/lib/image/image-presets/part-01';
import { BUILTIN_PRESET_SETS } from '@dockflow/lib/image/image-presets/part-02';

export const BUILTIN_PRESET_ITEMS: PresetContentItem[] = BUILTIN_PRESET_SETS.flatMap(
  (s) => s.items,
);

export function presetCatalogueSummary(): {
  types: { type: PresetContentType; sets: number; items: number }[];
  totalSets: number;
  totalItems: number;
} {
  const types = PRESET_CONTENT_TYPES.map((type) => ({
    type,
    sets: BUILTIN_PRESET_SETS.filter((s) => s.type === type).length,
    items: BUILTIN_PRESET_ITEMS.filter((i) => i.type === type).length,
  }));
  return { types, totalSets: BUILTIN_PRESET_SETS.length, totalItems: BUILTIN_PRESET_ITEMS.length };
}

// ------------------------------------------------------------ user state

export interface UserPresetItem extends PresetContentItem {
  builtin?: false;
}

export interface PresetContentState {
  version: 1;
  /** folder names per type, in display order */
  groups: Partial<Record<PresetContentType, string[]>>;
  /** user items in display order (drag reorder rewrites this array) */
  items: UserPresetItem[];
  thumbnailSize: ThumbnailSize;
}

export type ThumbnailSize = 'small' | 'medium' | 'large' | 'list';
export const THUMBNAIL_SIZES: Record<ThumbnailSize, { width: number; height: number }> = {
  small: { width: 32, height: 32 },
  medium: { width: 56, height: 56 },
  large: { width: 96, height: 96 },
  list: { width: 24, height: 24 },
};

export const MAX_ITEMS = 2000;
export const MAX_GROUPS = 100;

export function cleanName(raw: unknown, fallback = ''): string {
  return typeof raw === 'string' ? raw.trim().slice(0, 200) : fallback;
}

export function normalizePresetContentState(raw: unknown): PresetContentState {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const groups: PresetContentState['groups'] = {};
  const rawGroups = (
    input.groups && typeof input.groups === 'object' ? input.groups : {}
  ) as Record<string, unknown>;
  for (const type of PRESET_CONTENT_TYPES) {
    const list = Array.isArray(rawGroups[type]) ? rawGroups[type] : [];
    const seen = new Set<string>();
    const cleaned: string[] = [];
    for (const g of list.slice(0, MAX_GROUPS)) {
      const name = cleanName(g);
      if (name && !seen.has(name)) {
        seen.add(name);
        cleaned.push(name);
      }
    }
    if (cleaned.length) groups[type] = cleaned;
  }
  const items: UserPresetItem[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const rawItems = Array.isArray(input.items) ? input.items : [];
  for (const rawItem of rawItems.slice(0, MAX_ITEMS)) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const r = rawItem as Record<string, unknown>;
    const type = PRESET_CONTENT_TYPES.includes(r.type as PresetContentType)
      ? (r.type as PresetContentType)
      : null;
    const name = cleanName(r.name);
    if (!type || !name) continue;
    const nameKey = `${type}:${name.toLowerCase()}`;
    if (seenNames.has(nameKey)) continue;
    seenNames.add(nameKey);
    let id = cleanName(r.id) || `${type}:user:${slug(name)}`;
    if (seenIds.has(id)) id = `${id}-${items.length + 1}`;
    seenIds.add(id);
    const group = cleanName(r.group, 'Ungrouped') || 'Ungrouped';
    if (group !== 'Ungrouped' && !(groups[type] ?? []).includes(group)) {
      groups[type] = [...(groups[type] ?? []), group].slice(0, MAX_GROUPS);
    }
    items.push({
      id,
      type,
      name,
      group,
      tags: Array.isArray(r.tags)
        ? r.tags
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.slice(0, 64))
            .slice(0, 20)
        : [],
      data:
        r.data && typeof r.data === 'object' && !Array.isArray(r.data)
          ? (r.data as Record<string, unknown>)
          : {},
    });
  }
  const thumbnailSize = (Object.keys(THUMBNAIL_SIZES) as ThumbnailSize[]).includes(
    input.thumbnailSize as ThumbnailSize,
  )
    ? (input.thumbnailSize as ThumbnailSize)
    : 'medium';
  return { version: 1, groups, items, thumbnailSize };
}

export type PresetContentOp =
  | { action: 'add'; item: Partial<PresetContentItem> & { type: PresetContentType; name: string } }
  | { action: 'rename'; id: string; newName: string }
  | { action: 'delete'; id: string }
  | { action: 'duplicate'; id: string }
  | { action: 'create-group'; type: PresetContentType; group: string }
  | { action: 'rename-group'; type: PresetContentType; group: string; newName: string }
  | { action: 'delete-group'; type: PresetContentType; group: string }
  | { action: 'move'; id: string; group?: string; index?: number }
  | { action: 'load-set'; setId: string; mode: 'append' | 'replace' }
  | { action: 'reset-type'; type: PresetContentType }
  | { action: 'set-thumbnail-size'; size: ThumbnailSize };

export function uniqueName(
  state: PresetContentState,
  type: PresetContentType,
  base: string,
): string {
  const taken = new Set(
    state.items.filter((i) => i.type === type).map((i) => i.name.toLowerCase()),
  );
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base} ${n}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/** Preset Manager operations over the user library (§32): groups/
 * folders, drag reorder (move to group+index), load/append/replace a
 * built-in set into the user library, reset a type to built-ins. */
export function presetContentOp(
  rawState: PresetContentState,
  op: PresetContentOp,
): PresetContentState {
  const state = normalizePresetContentState(rawState);
  switch (op.action) {
    case 'add': {
      const name = uniqueName(state, op.item.type, cleanName(op.item.name, 'Untitled preset'));
      state.items.push({
        id: `${op.item.type}:user:${slug(name)}-${state.items.length + 1}`,
        type: op.item.type,
        name,
        group: cleanName(op.item.group, 'Ungrouped') || 'Ungrouped',
        tags: op.item.tags ?? [],
        data: op.item.data ?? {},
      });
      break;
    }
    case 'rename': {
      const found = state.items.find((i) => i.id === op.id);
      if (!found) throw new Error(`Unknown preset ${op.id}`);
      const newName = cleanName(op.newName);
      if (!newName) throw new Error('Preset rename needs a new name');
      if (
        state.items.some(
          (i) =>
            i !== found && i.type === found.type && i.name.toLowerCase() === newName.toLowerCase(),
        )
      )
        throw new Error(`Preset ${newName} already exists`);
      found.name = newName;
      break;
    }
    case 'delete':
      state.items = state.items.filter((i) => i.id !== op.id);
      break;
    case 'duplicate': {
      const found = state.items.find((i) => i.id === op.id);
      if (!found) throw new Error(`Unknown preset ${op.id}`);
      const name = uniqueName(state, found.type, `${found.name} copy`);
      state.items.push({
        ...structuredClone(found),
        id: `${found.type}:user:${slug(name)}-${state.items.length + 1}`,
        name,
      });
      break;
    }
    case 'create-group': {
      const group = cleanName(op.group);
      if (!group) throw new Error('Group needs a name');
      const list = state.groups[op.type] ?? [];
      if (!list.includes(group)) state.groups[op.type] = [...list, group].slice(0, MAX_GROUPS);
      break;
    }
    case 'rename-group': {
      const newName = cleanName(op.newName);
      if (!newName) throw new Error('Group rename needs a new name');
      state.groups[op.type] = (state.groups[op.type] ?? []).map((g) =>
        g === op.group ? newName : g,
      );
      for (const i of state.items)
        if (i.type === op.type && i.group === op.group) i.group = newName;
      break;
    }
    case 'delete-group':
      state.groups[op.type] = (state.groups[op.type] ?? []).filter((g) => g !== op.group);
      for (const i of state.items)
        if (i.type === op.type && i.group === op.group) i.group = 'Ungrouped';
      break;
    case 'move': {
      const at = state.items.findIndex((i) => i.id === op.id);
      if (at < 0) throw new Error(`Unknown preset ${op.id}`);
      const [moved] = state.items.splice(at, 1);
      if (op.group) moved!.group = cleanName(op.group, moved!.group);
      const sameType = state.items.filter((i) => i.type === (moved?.type ?? ''));
      const wanted = Math.max(0, Math.min(op.index ?? sameType.length, sameType.length));
      if (wanted >= sameType.length) state.items.push(moved!);
      else state.items.splice(state.items.indexOf(sameType[wanted]!), 0, moved!);
      break;
    }
    case 'load-set': {
      const found = BUILTIN_PRESET_SETS.find((s) => s.id === op.setId);
      if (!found) throw new Error(`Unknown preset set ${op.setId}`);
      if (op.mode === 'replace') state.items = state.items.filter((i) => i.type !== found.type);
      for (const builtin of found.items) {
        const name = uniqueName(state, found.type, builtin.name);
        state.items.push({
          id: `${found.type}:user:${slug(name)}-${state.items.length + 1}`,
          type: found.type,
          name,
          group: found.name,
          tags: [...builtin.tags],
          data: structuredClone(builtin.data),
        });
      }
      break;
    }
    case 'reset-type':
      state.items = state.items.filter((i) => i.type !== op.type);
      delete state.groups[op.type];
      break;
    case 'set-thumbnail-size':
      state.thumbnailSize = op.size;
      break;
  }
  return normalizePresetContentState(state);
}

// ---------------------------------------------------------------- search

export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface PresetSearchHit extends PresetContentItem {
  source: 'builtin' | 'user';
}

/** Search across every preset type and panel: name, group, type and
 * tags, diacritics-folded, name matches first. */
export function searchPresets(
  query: string,
  options: {
    type?: PresetContentType | undefined;
    userItems?: PresetContentItem[] | undefined;
    includeBuiltin?: boolean | undefined;
    limit?: number | undefined;
  } = {},
): PresetSearchHit[] {
  const q = fold(query.trim());
  const pool: PresetSearchHit[] = [
    ...(options.includeBuiltin === false
      ? []
      : BUILTIN_PRESET_ITEMS.map((i) => ({ ...i, source: 'builtin' as const }))),
    ...(options.userItems ?? []).map((i) => ({ ...i, source: 'user' as const })),
  ].filter((i) => !options.type || i.type === options.type);
  if (!q) return pool.slice(0, options.limit ?? 200);
  const scored = pool
    .map((hit) => {
      const name = fold(hit.name);
      const haystack = fold(`${hit.name} ${hit.group} ${hit.type} ${hit.tags.join(' ')}`);
      const score = name.startsWith(q) ? 0 : name.includes(q) ? 1 : haystack.includes(q) ? 2 : -1;
      return { hit, score };
    })
    .filter((s) => s.score >= 0)
    .sort((a, b) => a.score - b.score || a.hit.name.localeCompare(b.hit.name));
  return scored.slice(0, options.limit ?? 200).map((s) => s.hit);
}

// ------------------------------------------------------------- thumbnail

export interface PresetThumbnail {
  width: number;
  height: number;
  kind: 'color' | 'gradient' | 'svg' | 'text';
  css?: string;
  svgPath?: string;
  label: string;
}

/** Thumbnail descriptor at the chosen size: swatches render as a
 * colour chip, gradients/skies as a CSS gradient, shapes/contours/
 * brushes as an SVG path, everything else as a labelled tile. */
export function presetThumbnail(
  preset: PresetContentItem,
  size: ThumbnailSize = 'medium',
): PresetThumbnail {
  const { width, height } = THUMBNAIL_SIZES[size] ?? THUMBNAIL_SIZES.medium;
  const data = preset.data;
  if (preset.type === 'swatches' && typeof data.hex === 'string')
    return { width, height, kind: 'color', css: data.hex, label: preset.name };
  if ((preset.type === 'gradients' || preset.type === 'skies') && Array.isArray(data.stops)) {
    const stops = (data.stops as { offset: number; color: string }[])
      .map((s) => `${s.color} ${s.offset}%`)
      .join(', ');
    return {
      width,
      height,
      kind: 'gradient',
      css: `linear-gradient(90deg, ${stops})`,
      label: preset.name,
    };
  }
  if (preset.type === 'shapes' && typeof data.path === 'string')
    return { width, height, kind: 'svg', svgPath: data.path, label: preset.name };
  if (preset.type === 'contours' && Array.isArray(data.points)) {
    const pts = data.points as [number, number][];
    const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${100 - y}`).join(' ');
    return { width, height, kind: 'svg', svgPath: d, label: preset.name };
  }
  if (preset.type === 'patterns' && Array.isArray(data.colors)) {
    const [a, b] = data.colors as string[];
    return {
      width,
      height,
      kind: 'gradient',
      css: `repeating-conic-gradient(${a} 0% 25%, ${b} 0% 50%) 0 0 / 16px 16px`,
      label: preset.name,
    };
  }
  if (preset.type === 'brushes') {
    const hardness = typeof data.hardness === 'number' ? data.hardness : 50;
    return {
      width,
      height,
      kind: 'gradient',
      css: `radial-gradient(circle, rgba(0,0,0,0.85) ${hardness / 2}%, transparent 70%)`,
      label: preset.name,
    };
  }
  return { width, height, kind: 'text', label: preset.name };
}

// ---------------------------------------------------------- export/import

export const PRESET_FILE_FORMAT = 'dockflow-image-presets';
export const FILE_EXTENSIONS: Record<PresetContentType, string> = {
  brushes: 'abr',
  swatches: 'aco',
  gradients: 'grd',
  patterns: 'pat',
  styles: 'asl',
  shapes: 'csh',
  tools: 'tpl',
  actions: 'atn',
  workspaces: 'psw',
  contours: 'shc',
  'colour-lookup': 'cube',
  'camera-raw': 'xmp',
  skies: 'sky',
  artboards: 'artboard',
  'new-documents': 'docpreset',
};

/**
 * Export user presets (one type, or all) as a versioned JSON file.
 * The filename carries the Photoshop extension for the type; the
 * content is the Dockflow container — Adobe-binary preset files are
 * status-only (§26), stated in the file itself.
 */
export function exportPresetFile(
  state: PresetContentState,
  type?: PresetContentType | undefined,
): { filename: string; mime: string; content: string; count: number } {
  const normalized = normalizePresetContentState(state);
  const items = normalized.items.filter((i) => !type || i.type === type);
  const payload = {
    format: PRESET_FILE_FORMAT,
    version: 1,
    note: 'Dockflow preset container (JSON). Adobe-binary preset formats are status-only.',
    exportedAt: new Date().toISOString(),
    type: type ?? 'all',
    groups: type ? { [type]: normalized.groups[type] ?? [] } : normalized.groups,
    items,
  };
  return {
    filename: type
      ? `dockflow-${type}.${FILE_EXTENSIONS[type]}.json`
      : 'dockflow-image-presets.json',
    mime: 'application/json',
    content: JSON.stringify(payload, null, 2),
    count: items.length,
  };
}

export function importPresetFile(
  rawState: PresetContentState,
  content: string,
  mode: 'append' | 'replace' = 'append',
): { state: PresetContentState; added: number; renamed: string[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error('Preset file is not valid JSON (Adobe-binary presets are status-only)');
  }
  const payload = parsed as Record<string, unknown>;
  if (payload.format !== PRESET_FILE_FORMAT || !Array.isArray(payload.items))
    throw new Error(`Not a ${PRESET_FILE_FORMAT} file`);
  const incoming = normalizePresetContentState({
    groups: payload.groups,
    items: payload.items,
  });
  const state = normalizePresetContentState(rawState);
  if (mode === 'replace') {
    const types = new Set(incoming.items.map((i) => i.type));
    state.items = state.items.filter((i) => !types.has(i.type));
  }
  const renamed: string[] = [];
  let added = 0;
  for (const preset of incoming.items) {
    const name = uniqueName(state, preset.type, preset.name);
    if (name !== preset.name) renamed.push(`${preset.name} → ${name}`);
    state.items.push({
      ...preset,
      name,
      id: `${preset.type}:user:${slug(name)}-${state.items.length + 1}`,
    });
    added++;
  }
  for (const type of PRESET_CONTENT_TYPES) {
    const extra = (incoming.groups[type] ?? []).filter(
      (g) => !(state.groups[type] ?? []).includes(g),
    );
    if (extra.length) state.groups[type] = [...(state.groups[type] ?? []), ...extra];
  }
  return { state: normalizePresetContentState(state), added, renamed };
}

// -------------------------------------------------------------- apply plan

export const APPLY_ACTIONS: Record<PresetContentType, string> = {
  brushes: 'set-brush-options',
  swatches: 'set-foreground-colour',
  gradients: 'set-gradient-tool',
  patterns: 'set-pattern-fill',
  styles: 'apply-layer-style',
  shapes: 'add-shape-layer',
  tools: 'activate-tool-preset',
  actions: 'play-action',
  workspaces: 'set-active-workspace',
  contours: 'set-effect-contour',
  'colour-lookup': 'apply-colour-lookup',
  'camera-raw': 'apply-raw-preset',
  skies: 'replace-sky',
  artboards: 'create-artboard',
  'new-documents': 'create-document',
};

/** What applying a preset does, in terms of the existing engines. */
export function presetApplyPlan(preset: PresetContentItem): {
  type: PresetContentType;
  action: string;
  summary: string;
  payload: Record<string, unknown>;
} {
  return {
    type: preset.type,
    action: APPLY_ACTIONS[preset.type],
    summary: `${APPLY_ACTIONS[preset.type]}: ${preset.name}`,
    payload: structuredClone(preset.data),
  };
}

// ------------------------------------------------------- sample content

export interface SampleImage {
  id: string;
  name: string;
  width: number;
  height: number;
  kind: 'landscape' | 'colour-chart' | 'portrait' | 'transparency' | 'type' | 'night';
  description: string;
  tags: string[];
}

export const SAMPLE_IMAGES: SampleImage[] = [
  {
    id: 'sample-landscape',
    name: 'Sample Landscape',
    width: 1600,
    height: 1000,
    kind: 'landscape',
    description: 'Procedural sunset landscape for adjustments, sky replacement and gradients',
    tags: ['photo', 'sky', 'gradient'],
  },
  {
    id: 'sample-colour-chart',
    name: 'Colour Chart',
    width: 1200,
    height: 900,
    kind: 'colour-chart',
    description: '24-patch colour chart for proofing, colour lookup and white balance',
    tags: ['colour', 'proof', 'lut'],
  },
  {
    id: 'sample-portrait',
    name: 'Sample Portrait',
    width: 1000,
    height: 1250,
    kind: 'portrait',
    description: 'Silhouette portrait for retouch, masking and skin-tone work',
    tags: ['portrait', 'retouch', 'mask'],
  },
  {
    id: 'sample-transparency',
    name: 'Transparency Test',
    width: 1000,
    height: 1000,
    kind: 'transparency',
    description: 'Checkerboard with alpha shapes for export and compositing checks',
    tags: ['alpha', 'export'],
  },
  {
    id: 'sample-type',
    name: 'Type Specimen',
    width: 1600,
    height: 900,
    kind: 'type',
    description: 'Type specimen with Slovak and Czech diacritics (ľščťžýáíé)',
    tags: ['type', 'diacritics'],
  },
  {
    id: 'sample-night',
    name: 'Night Sky',
    width: 1600,
    height: 1000,
    kind: 'night',
    description: 'Star field for noise reduction, HDR and sky work',
    tags: ['night', 'noise'],
  },
];

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
