import type { CadCamOperation, CadCamOperationKind } from '../../../functions/cad-types';
import { OP_KINDS, SURFACE_KINDS, TURNING_KINDS } from './part-01';
import { uid } from './uid';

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
