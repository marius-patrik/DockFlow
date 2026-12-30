import type {
  CadCamOperation,
  CadCamOperationKind,
  CadCamPostId,
  CadCamSetup,
} from '@dockflow/plugin-cad/functions/cad-types';

let counter = 0;
export const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${counter++}`;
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

export function defaultOperation(kind: CadCamOperationKind, toolId: string): CadCamOperation {
  const geometry: CadCamOperation['geometry'] = TURNING_KINDS.has(kind)
    ? kind === 'live-tool'
      ? {
          kind: 'points',
          points: [
            [10, 0],
            [10, 90],
            [10, 180],
            [10, 270],
          ],
        }
      : {
          // Turning profile: [axial Z, radius] points.
          kind: 'polyline',
          points: [
            [0, 15],
            [20, 15],
            [25, 10],
            [45, 10],
          ],
        }
    : kind === 'drill'
      ? {
          kind: 'points',
          points: [
            [-20, -10],
            [20, -10],
            [20, 10],
            [-20, 10],
          ],
        }
      : kind === 'bore' || kind === 'thread-mill'
        ? { kind: 'circle', cx: 0, cy: 0, radius: kind === 'bore' ? 10 : 5 }
        : kind === 'engrave' || kind === 'trace' || kind === 'slot'
          ? {
              kind: 'polyline',
              points: [
                [-20, 0],
                [0, 8],
                [20, 0],
              ],
            }
          : { kind: 'rect', x: -20, y: -12, width: 40, height: 24 };
  return {
    id: uid('op'),
    name: OP_KINDS.find((entry) => entry.kind === kind)?.label ?? kind,
    kind,
    toolId,
    geometry,
    stepdownMm: TURNING_KINDS.has(kind) ? 1.5 : 2.5,
    stepoverFraction: 0.45,
    drillCycle: kind === 'drill' ? 'peck' : undefined,
    peckMm: kind === 'drill' ? 3 : undefined,
    tabs: kind === 'contour' ? { count: 4, widthMm: 6, heightMm: 1.5 } : undefined,
    surface: SURFACE_KINDS.has(kind) ? { kind: 'dome', amplitudeMm: 10, baseZMm: 10 } : undefined,
    topZMm: SURFACE_KINDS.has(kind) ? 20 : undefined,
    depthMm: SURFACE_KINDS.has(kind) ? 10 : kind === 'face' ? 2 : kind === 'drill' ? 12 : 5,
    scallopHeightMm: kind === 'scallop-finishing' ? 0.01 : undefined,
    slopeThresholdDeg: kind === 'steep-shallow' ? 35 : kind === 'flat-finishing' ? 2 : undefined,
    workPlane: kind === 'indexed-3plus2' ? { tiltDeg: 30, rotateDeg: 0 } : undefined,
    maxToolAxisDeg: kind === 'multi-axis-contour' ? 45 : undefined,
    pitchMm: kind === 'thread-turn' ? 1.5 : undefined,
    threadStarts: kind === 'thread-turn' ? 1 : undefined,
    infeed: kind === 'thread-turn' ? 'modified-flank' : undefined,
    grooveZMm: kind === 'groove-part' ? 46 : undefined,
    grooveWidthMm: kind === 'groove-part' ? 3 : undefined,
    parting: kind === 'groove-part' ? true : undefined,
    liveToolMode: kind === 'live-tool' ? 'cross-drill' : undefined,
    probeKind: kind === 'probe' ? 'surface' : undefined,
  };
}

export function defaultSetup(): CadCamSetup {
  return {
    id: uid('setup'),
    name: 'Setup 1',
    stock: { kind: 'from-body', sizeMm: [54, 34, 12], offsetMm: [2, 2, 2] },
    wcs: { originMm: [0, 0, 0], axes: 'xyz', offsetCode: 'G54' },
    machineId: 'mill-3axis',
    materialId: 'aluminium-6061',
    fixtureName: 'Vice',
    operations: [defaultOperation('face', 'em10-flat'), defaultOperation('pocket', 'em6-flat')],
  };
}

export function download(name: string, text: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}
