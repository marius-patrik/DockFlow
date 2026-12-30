import type { CadCamOperationKind, CadCamPostId } from '@/lib/cad-types';

export const selectClass = 'h-7 w-full rounded-md border border-border bg-background px-1 text-xs';

export const POSTS: CadCamPostId[] = ['fanuc', 'haas', 'mazak', 'grbl', 'marlin'];

export const OP_KINDS: Array<{ kind: CadCamOperationKind; label: string; toolId: string }> = [
  { kind: 'face', label: 'Face', toolId: 'em10-flat' },
  { kind: 'adaptive-clearing', label: '2D adaptive clearing', toolId: 'em6-flat' },
  { kind: 'pocket', label: '2D pocket', toolId: 'em6-flat' },
  { kind: 'contour', label: '2D contour', toolId: 'em6-flat' },
  { kind: 'slot', label: 'Slot', toolId: 'em6-flat' },
  { kind: 'thread-mill', label: 'Thread mill', toolId: 'em3-flat' },
  { kind: 'bore', label: 'Bore', toolId: 'em6-flat' },
  { kind: 'engrave', label: 'Engrave', toolId: 'vbit60' },
  { kind: 'trace', label: 'Trace', toolId: 'em3-flat' },
  { kind: 'chamfer', label: '2D chamfer', toolId: 'chamfer90' },
  { kind: 'drill', label: 'Drill', toolId: 'drill5' },
  { kind: 'adaptive-3d', label: '3D adaptive (rest)', toolId: 'em6-flat' },
  { kind: 'horizontal-clearing', label: 'Horizontal clearing', toolId: 'em6-flat' },
  { kind: 'parallel-finishing', label: 'Parallel finishing', toolId: 'em6-ball' },
  { kind: 'contour-finishing', label: 'Contour finishing (constant Z)', toolId: 'em6-ball' },
  { kind: 'scallop-finishing', label: 'Scallop finishing', toolId: 'em6-ball' },
  { kind: 'pencil-finishing', label: 'Pencil finishing', toolId: 'em3-flat' },
  { kind: 'radial-finishing', label: 'Radial finishing', toolId: 'em6-ball' },
  { kind: 'spiral-finishing', label: 'Spiral finishing', toolId: 'em6-ball' },
  { kind: 'morphed-spiral', label: 'Morphed spiral', toolId: 'em6-ball' },
  { kind: 'flow-finishing', label: 'Flow finishing', toolId: 'em6-ball' },
  { kind: 'steep-shallow', label: 'Steep & shallow', toolId: 'em6-ball' },
  { kind: 'flat-finishing', label: 'Flat-area finishing', toolId: 'em10-flat' },
  { kind: 'indexed-3plus2', label: '3+2 indexed', toolId: 'em6-ball' },
  { kind: 'swarf', label: 'Swarf (5-axis flank)', toolId: 'em6-flat' },
  { kind: 'multi-axis-contour', label: 'Multi-axis contour', toolId: 'em6-ball' },
  { kind: 'turn-rough', label: 'Turning rough', toolId: 'turn-cnmg' },
  { kind: 'turn-finish', label: 'Turning finish', toolId: 'turn-cnmg' },
  { kind: 'groove-part', label: 'Groove / parting', toolId: 'turn-cnmg' },
  { kind: 'thread-turn', label: 'Thread turning', toolId: 'turn-cnmg' },
  { kind: 'turn-drill', label: 'Centreline drill/bore', toolId: 'drill5' },
  { kind: 'live-tool', label: 'Live-tool milling', toolId: 'em6-flat' },
  { kind: 'subspindle-transfer', label: 'Sub-spindle transfer', toolId: 'turn-cnmg' },
  { kind: 'probe', label: 'Probing cycle', toolId: 'em3-flat' },
];

export const SURFACE_KINDS = new Set<CadCamOperationKind>([
  'adaptive-3d',
  'horizontal-clearing',
  'parallel-finishing',
  'contour-finishing',
  'scallop-finishing',
  'pencil-finishing',
  'radial-finishing',
  'spiral-finishing',
  'morphed-spiral',
  'flow-finishing',
  'steep-shallow',
  'flat-finishing',
  'indexed-3plus2',
  'swarf',
  'multi-axis-contour',
  'probe',
]);

export const TURNING_KINDS = new Set<CadCamOperationKind>([
  'turn-rough',
  'turn-finish',
  'groove-part',
  'thread-turn',
  'turn-drill',
  'live-tool',
  'subspindle-transfer',
]);
