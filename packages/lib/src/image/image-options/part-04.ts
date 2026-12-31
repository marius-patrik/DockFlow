import type { DialogSession } from '@dockflow/lib/image/image-options/part-03';

export function dialogDirty(session: DialogSession): boolean {
  return JSON.stringify(session.values) !== JSON.stringify(session.initial);
}

export function dialogEdit(session: DialogSession, patch: Record<string, unknown>): DialogSession {
  if (session.status !== 'open') throw new Error(`Dialog ${session.dialogId} is ${session.status}`);
  return { ...session, values: { ...session.values, ...patch } };
}

/** Alt/Option reset: values return to initial, session stays open. */
export function dialogReset(session: DialogSession): DialogSession {
  if (session.status !== 'open') throw new Error(`Dialog ${session.dialogId} is ${session.status}`);
  return { ...session, values: { ...session.initial } };
}

export function dialogCommit(session: DialogSession): DialogSession {
  if (session.status !== 'open') throw new Error(`Dialog ${session.dialogId} is ${session.status}`);
  return { ...session, status: 'committed' };
}

export function dialogCancel(session: DialogSession): DialogSession {
  if (session.status !== 'open') throw new Error(`Dialog ${session.dialogId} is ${session.status}`);
  return { ...session, values: { ...session.initial }, status: 'cancelled' };
}

/** Image Size live estimate: uncompressed bytes + rough compressed size. */
export function imageSizeEstimate(input: {
  width: number;
  height: number;
  channels?: number | undefined;
  bitDepth?: number | undefined;
  layers?: number | undefined;
}): { pixels: number; uncompressedBytes: number; estimatedPsdBytes: number; megapixels: number } {
  const width = Math.max(1, Math.round(input.width));
  const height = Math.max(1, Math.round(input.height));
  const channels = Math.max(1, input.channels ?? 4);
  const bytesPerChannel = Math.max(1, (input.bitDepth ?? 8) / 8);
  const layers = Math.max(1, input.layers ?? 1);
  const pixels = width * height;
  const uncompressedBytes = Math.round(pixels * channels * bytesPerChannel * layers);
  return {
    pixels,
    uncompressedBytes,
    // PSD RLE typically lands well under raw for photographic content.
    estimatedPsdBytes: Math.round(uncompressedBytes * 0.6) + 4096,
    megapixels: Math.round((pixels / 1_000_000) * 100) / 100,
  };
}

// ---------------------------------------------------------- preset manager

export const PRESET_TYPES = [
  'brushes',
  'swatches',
  'gradients',
  'styles',
  'patterns',
  'contours',
  'tools',
  'shapes',
] as const;
export type PresetType = (typeof PRESET_TYPES)[number];

export interface PresetItem {
  name: string;
  data?: Record<string, unknown> | undefined;
}
export type PresetLibrary = Record<PresetType, PresetItem[]>;

export function emptyPresetLibrary(): PresetLibrary {
  return Object.fromEntries(PRESET_TYPES.map((t) => [t, []])) as unknown as PresetLibrary;
}

export function normalizePresetLibrary(raw: unknown): PresetLibrary {
  const lib = emptyPresetLibrary();
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  for (const type of PRESET_TYPES) {
    const items = Array.isArray(input[type]) ? input[type] : [];
    const seen = new Set<string>();
    for (const item of items.slice(0, 1000)) {
      const name =
        item && typeof item === 'object' && typeof (item as PresetItem).name === 'string'
          ? (item as PresetItem).name.slice(0, 200)
          : null;
      if (!name || seen.has(name)) continue;
      seen.add(name);
      const data = (item as PresetItem).data;
      lib[type].push({
        name,
        ...(data && typeof data === 'object' ? { data: data as Record<string, unknown> } : {}),
      });
    }
  }
  return lib;
}

/**
 * Preset Manager operations: load (replace), append (merge, existing
 * names win), replace (same as load), save-set (export current),
 * reset (clear to built-in = empty user set), rename, delete.
 */
export function presetManagerOp(
  library: PresetLibrary,
  op: {
    type: PresetType;
    action: 'load' | 'append' | 'replace' | 'reset' | 'rename' | 'delete';
    items?: PresetItem[] | undefined;
    name?: string | undefined;
    newName?: string | undefined;
  },
): PresetLibrary {
  const next = normalizePresetLibrary(library);
  if (!PRESET_TYPES.includes(op.type)) throw new Error(`Unknown preset type ${op.type}`);
  const incoming = normalizePresetLibrary({ [op.type]: op.items ?? [] })[op.type];
  switch (op.action) {
    case 'load':
    case 'replace':
      next[op.type] = incoming;
      break;
    case 'append': {
      const names = new Set(next[op.type].map((i) => i.name));
      next[op.type] = [...next[op.type], ...incoming.filter((i) => !names.has(i.name))];
      break;
    }
    case 'reset':
      next[op.type] = [];
      break;
    case 'rename': {
      const item = next[op.type].find((i) => i.name === op.name);
      if (!item || !op.newName)
        throw new Error('Preset rename needs an existing name and a new name');
      if (next[op.type].some((i) => i.name === op.newName && i !== item))
        throw new Error(`Preset ${op.newName} already exists`);
      item.name = op.newName.slice(0, 200);
      break;
    }
    case 'delete':
      next[op.type] = next[op.type].filter((i) => i.name !== op.name);
      break;
  }
  return next;
}

// ------------------------------------------- missing-resource batch resolve

export interface MissingResource {
  kind: 'font' | 'link' | 'profile';
  name: string;
  /** suggested substitute/relink target/profile policy, if known */
  suggestion?: string | undefined;
}

export interface ResolutionDecision {
  kind: MissingResource['kind'];
  name: string;
  action: 'substitute' | 'relink' | 'convert' | 'keep' | 'skip';
  target?: string;
}

/**
 * Batch resolution plan for the missing fonts/links/profile-mismatch
 * dialogs: one decision per resource, applying a per-kind policy with
 * per-item overrides. Unresolvable items are skipped, never faked.
 */
export function resolutionPlan(
  missing: MissingResource[],
  policy: Partial<Record<MissingResource['kind'], string>> = {},
  overrides: Record<string, string> = {},
): { decisions: ResolutionDecision[]; resolved: number; skipped: number } {
  const decisions = missing.map((m): ResolutionDecision => {
    const choice = overrides[m.name] ?? policy[m.kind] ?? 'suggested';
    if (choice === 'skip') return { kind: m.kind, name: m.name, action: 'skip' };
    if (m.kind === 'profile') {
      if (choice === 'keep') return { kind: m.kind, name: m.name, action: 'keep' };
      return { kind: m.kind, name: m.name, action: 'convert', target: m.suggestion ?? 'srgb' };
    }
    const target = choice === 'suggested' ? m.suggestion : choice;
    if (!target) return { kind: m.kind, name: m.name, action: 'skip' };
    return {
      kind: m.kind,
      name: m.name,
      action: m.kind === 'font' ? 'substitute' : 'relink',
      target,
    };
  });
  const skipped = decisions.filter((d) => d.action === 'skip').length;
  return { decisions, resolved: decisions.length - skipped, skipped };
}
