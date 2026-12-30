import type { CadCamBounds, CadCamOperation, CadCamResult, CadCamSurface } from '../../cad-types';
import { CamSurfaceModel } from '../cam-surface';
import { clamp } from './clamp';

/**
 * In-process stock verification: replay each operation's moves into a
 * heightmap and report remaining/gouge volume against the target
 * surface after every operation.
 */
export function stockVerification(input: {
  result: CadCamResult;
  stockBounds: CadCamBounds;
  surface: CadCamSurface;
  toolDiameterMm?: number | undefined;
}): Array<{
  operationId: string;
  name: string;
  remainingVolumeMm3: number;
  gougeVolumeMm3: number;
  completeFraction: number;
}> {
  const stock = input.stockBounds;
  const sizeX = Math.max(stock.max[0] - stock.min[0], 0.1);
  const sizeY = Math.max(stock.max[1] - stock.min[1], 0.1);
  const cell = clamp(Math.max(sizeX, sizeY) / 60, 0.25, 5);
  const gridX = Math.max(1, Math.ceil(sizeX / cell));
  const gridY = Math.max(1, Math.ceil(sizeY / cell));
  const heights = new Float64Array(gridX * gridY).fill(stock.max[2]);
  const op = {
    id: 'verify',
    name: 'verify',
    kind: 'parallel-finishing',
    toolId: '',
    geometry: { kind: 'rect', x: stock.min[0], y: stock.min[1], width: sizeX, height: sizeY },
    depthMm: stock.max[2] - stock.min[2],
    surface: input.surface,
  } as CadCamOperation;
  const model = new CamSurfaceModel(op, {
    setup: {} as never,
    stock,
    machineAxes: 3,
    tool: {} as never,
    topZ: stock.max[2],
    depth: stock.max[2] - stock.min[2],
    stepover: cell,
    stepdown: cell,
    feed: 1,
    plungeFeed: 1,
    safeZ: stock.max[2] + 5,
    leave: 0,
  });
  const radius = (input.toolDiameterMm ?? 6) / 2;
  const initialRemaining = () => {
    let volume = 0;
    for (let gy = 0; gy < gridY; gy++)
      for (let gx = 0; gx < gridX; gx++) {
        const x = stock.min[0] + (gx + 0.5) * cell;
        const y = stock.min[1] + (gy + 0.5) * cell;
        volume += Math.max(0, stock.max[2] - model.height(x, y)) * cell * cell;
      }
    return volume;
  };
  const initial = Math.max(initialRemaining(), 1e-9);
  const report: ReturnType<typeof stockVerification> = [];
  for (const operation of input.result.operations) {
    for (let i = 1; i < operation.moves.length; i++) {
      const a = operation.moves[i - 1]!;
      const b = operation.moves[i]!;
      if (b.type === 'rapid') continue;
      const dist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      const steps = Math.max(1, Math.ceil(dist / (cell / 2)));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        const z = a.z + (b.z - a.z) * t;
        const gx0 = Math.max(0, Math.floor((x - radius - stock.min[0]) / cell));
        const gx1 = Math.min(gridX - 1, Math.floor((x + radius - stock.min[0]) / cell));
        const gy0 = Math.max(0, Math.floor((y - radius - stock.min[1]) / cell));
        const gy1 = Math.min(gridY - 1, Math.floor((y + radius - stock.min[1]) / cell));
        for (let gy = gy0; gy <= gy1; gy++)
          for (let gx = gx0; gx <= gx1; gx++) {
            const cx = stock.min[0] + (gx + 0.5) * cell;
            const cy = stock.min[1] + (gy + 0.5) * cell;
            if (Math.hypot(cx - x, cy - y) <= radius) {
              const idx = gy * gridX + gx;
              if (z < (heights[idx] ?? 0)) heights[idx] = z;
            }
          }
      }
    }
    let remaining = 0;
    let gouge = 0;
    for (let gy = 0; gy < gridY; gy++)
      for (let gx = 0; gx < gridX; gx++) {
        const x = stock.min[0] + (gx + 0.5) * cell;
        const y = stock.min[1] + (gy + 0.5) * cell;
        const target = model.height(x, y);
        const height = heights[gy * gridX + gx] ?? 0;
        remaining += Math.max(0, height - target) * cell * cell;
        gouge += Math.max(0, target - height) * cell * cell;
      }
    report.push({
      operationId: operation.operationId,
      name: operation.name,
      remainingVolumeMm3: remaining,
      gougeVolumeMm3: gouge,
      completeFraction: clamp(1 - remaining / initial, 0, 1),
    });
  }
  return report;
}
