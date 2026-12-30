import type {
  CadCamBounds,
  CadCamResult,
  CadCamSetup,
  CadCamSimulation,
  CadCamTool,
  CadDesign,
} from '../cad-types';
import { camToolsForDesign } from './cam';
import { clamp } from './cam-post-clamp';

/** Inverse of the WCS transform applied during generation. */
function toModel(setup: CadCamSetup, x: number, y: number, z: number): [number, number, number] {
  const axes =
    /^[xyz]{3}$/.test(setup.wcs.axes) && new Set(setup.wcs.axes).size === 3
      ? setup.wcs.axes
      : 'xyz';
  const wcs = [x, y, z];
  const model: [number, number, number] = [0, 0, 0];
  [...axes].forEach((axis, i) => {
    model['xyz'.indexOf(axis)] = wcs[i] ?? 0;
  });
  return [
    model[0] + setup.wcs.originMm[0],
    model[1] + setup.wcs.originMm[1],
    model[2] + setup.wcs.originMm[2],
  ];
}

export function simulateCamToolpaths(input: {
  design: CadDesign;
  setup: CadCamSetup;
  result: CadCamResult;
  modelBounds: CadCamBounds | null;
}): CadCamSimulation {
  const { setup, result } = input;
  const tools = camToolsForDesign(input.design);
  const stock = result.stockBounds;
  const sizeX = Math.max(stock.max[0] - stock.min[0], 0.1);
  const sizeY = Math.max(stock.max[1] - stock.min[1], 0.1);
  const cell = clamp(Math.max(sizeX, sizeY) / 80, 0.25, 5);
  const gridX = Math.max(1, Math.ceil(sizeX / cell));
  const gridY = Math.max(1, Math.ceil(sizeY / cell));
  const heights = new Float64Array(gridX * gridY).fill(stock.max[2]);
  const cylinder = setup.stock.kind === 'cylinder';
  const centre: [number, number] = [
    (stock.min[0] + stock.max[0]) / 2,
    (stock.min[1] + stock.max[1]) / 2,
  ];
  const inStock = (x: number, y: number) =>
    cylinder
      ? Math.hypot(x - centre[0], y - centre[1]) <= sizeX / 2
      : x >= stock.min[0] && x <= stock.max[0] && y >= stock.min[1] && y <= stock.max[1];
  for (let gy = 0; gy < gridY; gy++)
    for (let gx = 0; gx < gridX; gx++) {
      const x = stock.min[0] + (gx + 0.5) * cell;
      const y = stock.min[1] + (gy + 0.5) * cell;
      if (!inStock(x, y)) heights[gy * gridX + gx] = stock.min[2];
    }
  const cellAt = (x: number, y: number) => {
    const gx = Math.floor((x - stock.min[0]) / cell);
    const gy = Math.floor((y - stock.min[1]) / cell);
    return gx >= 0 && gx < gridX && gy >= 0 && gy < gridY ? gy * gridX + gx : -1;
  };

  let holderCollisions = 0;
  let rapidInStockMoves = 0;
  let fixtureCollisions = 0;

  for (const op of result.operations) {
    const toolDef: CadCamTool | undefined = tools.find((t) => t.id === op.toolId);
    const radius = (toolDef?.diameterMm ?? 6) / 2;
    const holderRadius = (toolDef?.holderDiameterMm ?? 16) / 2;
    const stickOut = toolDef?.stickOutMm ?? 25;
    const modelMoves = op.moves.map((m) => {
      const [x, y, z] = toModel(setup, m.x, m.y, m.z);
      return { type: m.type, x, y, z };
    });
    for (let i = 1; i < modelMoves.length; i++) {
      const a = modelMoves[i - 1]!;
      const b = modelMoves[i]!;
      const dist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      const steps = Math.max(1, Math.ceil(dist / (cell / 2)));
      if (b.type === 'rapid') {
        const idx = cellAt(b.x, b.y);
        if (idx >= 0 && b.z < (heights[idx] ?? 0) - 0.01 && inStock(b.x, b.y)) rapidInStockMoves++;
        continue;
      }
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        const z = a.z + (b.z - a.z) * t;
        for (const bounds of setup.fixtureBounds ?? [])
          if (
            x >= bounds.min[0] &&
            x <= bounds.max[0] &&
            y >= bounds.min[1] &&
            y <= bounds.max[1] &&
            z < bounds.max[2]
          ) {
            fixtureCollisions++;
            break;
          }
        // Stamp the tool disc into the heightmap.
        const gx0 = Math.max(0, Math.floor((x - radius - stock.min[0]) / cell));
        const gx1 = Math.min(gridX - 1, Math.floor((x + radius - stock.min[0]) / cell));
        const gy0 = Math.max(0, Math.floor((y - radius - stock.min[1]) / cell));
        const gy1 = Math.min(gridY - 1, Math.floor((y + radius - stock.min[1]) / cell));
        for (let gy = gy0; gy <= gy1; gy++)
          for (let gx = gx0; gx <= gx1; gx++) {
            const cx = stock.min[0] + (gx + 0.5) * cell;
            const cy = stock.min[1] + (gy + 0.5) * cell;
            if (Math.hypot(cx - x, cy - y) <= radius && inStock(cx, cy)) {
              const idx = gy * gridX + gx;
              if (z < (heights[idx] ?? 0)) heights[idx] = Math.max(z, stock.min[2] - 10);
            }
          }
        // Holder check on a coarser cadence: holder bottom vs stock
        // outside the tool disc.
        if (s % 8 === 0) {
          const holderBottom = z + stickOut;
          const hx0 = Math.max(0, Math.floor((x - holderRadius - stock.min[0]) / cell));
          const hx1 = Math.min(gridX - 1, Math.floor((x + holderRadius - stock.min[0]) / cell));
          const hy0 = Math.max(0, Math.floor((y - holderRadius - stock.min[1]) / cell));
          const hy1 = Math.min(gridY - 1, Math.floor((y + holderRadius - stock.min[1]) / cell));
          let hit = false;
          for (let gy = hy0; gy <= hy1 && !hit; gy++)
            for (let gx = hx0; gx <= hx1 && !hit; gx++) {
              const cx = stock.min[0] + (gx + 0.5) * cell;
              const cy = stock.min[1] + (gy + 0.5) * cell;
              const d = Math.hypot(cx - x, cy - y);
              if (
                d > radius &&
                d <= holderRadius &&
                (heights[gy * gridX + gx] ?? 0) > holderBottom + 0.01
              )
                hit = true;
            }
          if (hit) holderCollisions++;
        }
      }
    }
  }

  const cellArea = cell * cell;
  let remaining = 0;
  let stockVolume = 0;
  let gougeCells = 0;
  const model = input.modelBounds;
  for (let gy = 0; gy < gridY; gy++)
    for (let gx = 0; gx < gridX; gx++) {
      const x = stock.min[0] + (gx + 0.5) * cell;
      const y = stock.min[1] + (gy + 0.5) * cell;
      if (!inStock(x, y)) continue;
      const height = heights[gy * gridX + gx] ?? 0;
      stockVolume += (stock.max[2] - stock.min[2]) * cellArea;
      remaining += Math.max(0, height - stock.min[2]) * cellArea;
      if (
        model &&
        x >= model.min[0] &&
        x <= model.max[0] &&
        y >= model.min[1] &&
        y <= model.max[1] &&
        height < model.min[2] - 0.01
      )
        gougeCells++;
      for (const bounds of setup.avoidBounds ?? [])
        if (
          x >= bounds.min[0] &&
          x <= bounds.max[0] &&
          y >= bounds.min[1] &&
          y <= bounds.max[1] &&
          height < bounds.max[2] - 0.01
        )
          gougeCells++;
    }

  const warnings: string[] = [];
  if (gougeCells > 0)
    warnings.push(`${gougeCells} cells cut below the model / into avoid surfaces (gouge)`);
  if (holderCollisions > 0) warnings.push(`${holderCollisions} holder collision samples`);
  if (rapidInStockMoves > 0)
    warnings.push(`${rapidInStockMoves} rapid moves end inside remaining stock`);
  if (fixtureCollisions > 0) warnings.push(`${fixtureCollisions} fixture collision samples`);

  return {
    gridX,
    gridY,
    cellMm: cell,
    heightsMm: [...heights].map((h) => Math.round(h * 100) / 100),
    stockVolumeMm3: stockVolume,
    remainingVolumeMm3: remaining,
    removedVolumeMm3: Math.max(0, stockVolume - remaining),
    remainingFraction: stockVolume > 0 ? remaining / stockVolume : 1,
    gougeCells,
    holderCollisions,
    rapidInStockMoves,
    fixtureCollisions,
    warnings,
  };
}
