import type { VectorNode } from './model';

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

export type Rec = Record<string, unknown>;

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

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ObjectVersion {
  id: string;
  updatedAt: number;
  userId: string;
  deleted?: boolean;
}
