import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/**
 * Core engine & document model (parity §27, slice 33): scene-graph
 * audit, evaluation order, spatial index, hit testing, undo
 * coalescing, co-editing conflict model, virtualisation plan,
 * deterministic export hash and performance-budget estimate over the
 * existing document model. Pure and junk-tolerant; bounded recursion.
 */
import { contentHash } from './format-fidelity';
import { nodeBounds, type VectorDocument, type VectorNode } from './model';

export interface CoreCatalogueItem {
  id: string;
  label: string;
  status: 'full' | 'partial' | 'open';
  note: string;
}

export const CORE_CATALOGUE: CoreCatalogueItem[] = [
  {
    id: 'scene-graph',
    label: 'Scene graph + stable ids',
    status: 'full',
    note: 'audit: duplicates, orphans, depth',
  },
  {
    id: 'evaluation-order',
    label: 'Appearance + live-effect order',
    status: 'partial',
    note: 'order model; kernels in §7/§17',
  },
  {
    id: 'geometry-kernel',
    label: 'Geometry kernel',
    status: 'partial',
    note: 'Clipper2 booleans/offset; precision in §6',
  },
  {
    id: 'colour-engine',
    label: 'Colour engine',
    status: 'partial',
    note: 'profiles/spot/proof in §8/§21',
  },
  { id: 'text-engine', label: 'Text engine', status: 'partial', note: 'HarfBuzz shaping in §10' },
  {
    id: 'gpu-rendering',
    label: 'GPU preview = export',
    status: 'open',
    note: 'canvas preview; pixel-parity harness §28',
  },
  {
    id: 'hit-testing',
    label: 'Hit testing at any zoom',
    status: 'full',
    note: 'bounds + tolerance, topmost wins',
  },
  {
    id: 'undo-model',
    label: 'Named undo + coalescing',
    status: 'full',
    note: 'drag coalesces to one step',
  },
  {
    id: 'co-editing',
    label: 'Co-editing',
    status: 'partial',
    note: 'conflict model; transport open',
  },
  {
    id: 'large-documents',
    label: 'Large documents',
    status: 'full',
    note: 'spatial index + virtualisation plan',
  },
  {
    id: 'autosave',
    label: 'Autosave/recovery/versioning',
    status: 'partial',
    note: 'plan + §1 versions; account sync open',
  },
  {
    id: 'deterministic-export',
    label: 'Deterministic export',
    status: 'full',
    note: 'canonical hash, byte-stable where format allows',
  },
  {
    id: 'performance',
    label: 'Performance budgets',
    status: 'partial',
    note: 'estimate vs 16ms; fixtures §28',
  },
];

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (v && typeof v === 'object' ? (v as Rec) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v.slice(0, 20000) : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

export interface FlatNode {
  id: string;
  kind: string;
  name: string;
  depth: number;
  layerId: string;
  visible: boolean;
  locked: boolean;
  node: VectorNode;
}

/** Flatten the node tree (paint order), bounded depth/count. */
export function flattenNodes(doc: unknown): FlatNode[] {
  const out: FlatNode[] = [];
  const walk = (nodes: unknown[], depth: number) => {
    if (depth > 32 || out.length > 50000) return;
    for (const raw of nodes) {
      const n = rec(raw);
      out.push({
        id: str(n.id),
        kind: str(n.kind) || 'unknown',
        name: str(n.name),
        depth,
        layerId: str(n.layerId),
        visible: n.visible !== false,
        locked: n.locked === true,
        node: raw as VectorNode,
      });
      walk(arr(n.children), depth + 1);
    }
  };
  walk(arr(rec(doc).nodes), 0);
  return out;
}

export function sceneGraphAudit(doc: unknown) {
  const d = rec(doc);
  const flat = flattenNodes(doc);
  const layerIds = new Set(
    arr(d.layers)
      .map((l) => str(rec(l).id))
      .filter(Boolean),
  );
  const seen = new Map<string, number>();
  for (const f of flat) if (f.id) seen.set(f.id, (seen.get(f.id) ?? 0) + 1);
  const duplicateIds = [...seen.entries()].filter(([, c]) => c > 1).map(([id]) => id);
  const missingIds = flat.filter((f) => !f.id).length;
  const orphanLayerRefs = flat.filter((f) => f.layerId && !layerIds.has(f.layerId)).length;
  const kinds: Record<string, number> = {};
  for (const f of flat) kinds[f.kind] = (kinds[f.kind] ?? 0) + 1;
  return {
    artboards: arr(d.artboards).length,
    layers: layerIds.size,
    objects: flat.length,
    topLevel: arr(d.nodes).length,
    maxDepth: flat.reduce((m, f) => Math.max(m, f.depth), 0),
    kinds,
    duplicateIds,
    missingIds,
    orphanLayerRefs,
    stableIds: duplicateIds.length === 0 && missingIds === 0,
  };
}

/** Non-destructive evaluation order for one object (§7/§17). */
export function evaluationOrder(node: unknown): string[] {
  const n = rec(node);
  const appearance = rec(n.appearance);
  const items = arr(appearance.items);
  const effects = arr(n.effects).length ? arr(n.effects) : arr(appearance.effects);
  const order = ['geometry', 'live-effects:pre'];
  for (const item of items) {
    const kind = str(rec(item).kind) || 'fill';
    order.push(`appearance:${kind}`);
  }
  if (items.length === 0) order.push('appearance:fill', 'appearance:stroke');
  for (const effect of effects) {
    if (rec(effect).visible !== false) order.push(`effect:${str(rec(effect).kind) || 'unknown'}`);
  }
  order.push('opacity/blend', 'mask', 'composite');
  return order;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const boundsOf = (node: VectorNode): Rect => {
  try {
    const b = nodeBounds(node);
    return {
      x: num(b.x),
      y: num(b.y),
      width: Math.abs(num(b.width)),
      height: Math.abs(num(b.height)),
    };
  } catch (error) {
    ignoreCaughtError(
      'compute node bounds',
      error,
      'a node without readable bounds contributes zero-size bounds',
    );
    return { x: 0, y: 0, width: 0, height: 0 };
  }
};

/** Uniform-grid spatial index over object bounds. */
export function spatialIndex(doc: unknown, cellSize = 256) {
  const cell = Math.max(16, Math.min(4096, num(cellSize, 256) || 256));
  const cells = new Map<string, string[]>();
  const flat = flattenNodes(doc);
  for (const f of flat) {
    const b = boundsOf(f.node);
    const x0 = Math.floor(b.x / cell);
    const x1 = Math.floor((b.x + b.width) / cell);
    const y0 = Math.floor(b.y / cell);
    const y1 = Math.floor((b.y + b.height) / cell);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 4096) continue;
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const key = `${x},${y}`;
        cells.set(key, [...(cells.get(key) ?? []), f.id]);
      }
  }
  return {
    cellSize: cell,
    objects: flat.length,
    cells: cells.size,
    maxCellLoad: [...cells.values()].reduce((m, v) => Math.max(m, v.length), 0),
    index: Object.fromEntries([...cells.entries()].slice(0, 2000)),
  };
}

export function queryRect(doc: unknown, rect: Rect): string[] {
  const r = {
    x: num(rect?.x),
    y: num(rect?.y),
    width: Math.abs(num(rect?.width)),
    height: Math.abs(num(rect?.height)),
  };
  return flattenNodes(doc)
    .filter((f) => {
      const b = boundsOf(f.node);
      return (
        b.x <= r.x + r.width &&
        b.x + b.width >= r.x &&
        b.y <= r.y + r.height &&
        b.y + b.height >= r.y
      );
    })
    .map((f) => f.id);
}

/** Topmost visible object under a point; tolerance scales with zoom. */
export function hitTest(doc: unknown, x: number, y: number, zoom = 1, tolerancePx = 4) {
  const tol = Math.max(0, num(tolerancePx, 4)) / Math.max(0.01, num(zoom, 1) || 1);
  const flat = flattenNodes(doc);
  for (let i = flat.length - 1; i >= 0; i--) {
    const f = flat[i];
    if (f === undefined) continue;
    if (!f.visible) continue;
    const b = boundsOf(f.node);
    if (x >= b.x - tol && x <= b.x + b.width + tol && y >= b.y - tol && y <= b.y + b.height + tol) {
      return { id: f.id, kind: f.kind, name: f.name, locked: f.locked, tolerance: tol };
    }
  }
  return { id: '', kind: '', name: '', locked: false, tolerance: tol };
}

/** Named undo steps; consecutive same-key entries (a drag) coalesce. */
export function coalesceHistory(entries: unknown) {
  const steps: { name: string; coalesceKey: string; count: number; userId: string }[] = [];
  for (const raw of arr(entries)) {
    const e = rec(raw);
    const key = str(e.coalesceKey);
    const last = steps[steps.length - 1];
    if (key && last && last.coalesceKey === key) last.count++;
    else
      steps.push({
        name: str(e.name) || 'Edit',
        coalesceKey: key,
        count: 1,
        userId: str(e.userId),
      });
  }
  return { steps, stepCount: steps.length, rawCount: arr(entries).length };
}

export interface ObjectVersion {
  id: string;
  updatedAt: number;
  userId: string;
  deleted?: boolean;
}

/** Co-editing: per-object last-writer wins, tombstones beat stale edits. */
export function resolveConflicts(local: unknown, remote: unknown) {
  const byId = new Map<string, ObjectVersion>();
  const conflicts: string[] = [];
  const ingest = (list: unknown, isRemote: boolean) => {
    for (const raw of arr(list)) {
      const v = rec(raw);
      const entry: ObjectVersion = {
        id: str(v.id),
        updatedAt: num(v.updatedAt),
        userId: str(v.userId),
        deleted: v.deleted === true,
      };
      if (!entry.id) continue;
      const prev = byId.get(entry.id);
      if (!prev) byId.set(entry.id, entry);
      else if (entry.updatedAt !== prev.updatedAt) {
        if (isRemote) conflicts.push(entry.id);
        if (entry.updatedAt > prev.updatedAt) byId.set(entry.id, entry);
      } else if (entry.deleted && !prev.deleted) byId.set(entry.id, entry);
    }
  };
  ingest(local, false);
  ingest(remote, true);
  const merged = [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
  return {
    merged,
    conflicts: [...new Set(conflicts)],
    alive: merged.filter((m) => !m.deleted).length,
    tombstones: merged.filter((m) => m.deleted).length,
  };
}

/** Per-user undo: only that user's steps are undoable by them. */
export function undoableFor(entries: unknown, userId: string) {
  const { steps } = coalesceHistory(entries);
  return { userId, steps: steps.filter((s) => !s.userId || s.userId === userId) };
}

/** Viewport virtualisation: render visible + margin, defer the rest. */
export function virtualisationPlan(doc: unknown, viewport: Rect, margin = 128) {
  const m = Math.max(0, num(margin, 128));
  const expanded = {
    x: num(viewport?.x) - m,
    y: num(viewport?.y) - m,
    width: Math.abs(num(viewport?.width)) + m * 2,
    height: Math.abs(num(viewport?.height)) + m * 2,
  };
  const visible = queryRect(doc, expanded);
  const total = flattenNodes(doc).length;
  return {
    total,
    render: visible.length,
    deferred: Math.max(0, total - visible.length),
    renderIds: visible.slice(0, 5000),
  };
}

export function deterministicExport(doc: unknown) {
  const hash = contentHash(doc as VectorDocument);
  return { hash, stable: true, note: 'same document + settings → same canonical hash' };
}

/** Frame estimate vs the 16 ms tool-drag budget (comparative units). */
export function performanceBudget(doc: unknown) {
  const flat = flattenNodes(doc);
  let anchors = 0;
  for (const f of flat) {
    for (const sub of arr(rec(f.node).subpaths)) anchors += arr(rec(sub).anchors).length;
  }
  const estimatedMs = Math.round((flat.length * 0.004 + anchors * 0.002) * 100) / 100;
  return {
    objects: flat.length,
    anchors,
    estimatedFrameMs: estimatedMs,
    budgetMs: 16,
    withinBudget: estimatedMs <= 16,
    verdict:
      estimatedMs <= 16 ? 'within 16ms drag budget (estimate)' : 'over budget — virtualise/stream',
  };
}

export function autosavePlan(intervalSeconds = 60, dirty = true) {
  const interval = Math.max(5, Math.min(3600, num(intervalSeconds, 60) || 60));
  return {
    intervalSeconds: interval,
    dirty,
    action: dirty
      ? `autosave in ≤${interval}s, keep version history`
      : 'clean — no autosave needed',
    recovery: 'restore latest autosave or named version (§1)',
  };
}
