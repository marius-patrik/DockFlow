import type { CadCamSetup } from '../../cad-types';
import { generateCamToolpaths } from '../cam';
import { simulateCamToolpaths } from '../simulate-cam-toolpaths';
import { booleanCheck } from './boolean-check';
import { designOf } from './design-of';
import { round } from './round';
import type { CadVerificationCheck } from './verification-fixtures';

export function camHarness(): CadVerificationCheck[] {
  const design = designOf([]);
  const modelBounds = {
    min: [-25, -15, 0] as [number, number, number],
    max: [25, 15, 10] as [number, number, number],
  };
  const setup: CadCamSetup = {
    id: 'verify-setup',
    name: 'Verification setup',
    stock: { kind: 'from-body', sizeMm: [54, 34, 12], offsetMm: [2, 2, 2] },
    wcs: { originMm: [0, 0, 12], axes: 'xyz', offsetCode: 'G54' },
    machineId: 'mill-3axis',
    materialId: 'aluminium-6061',
    fixtureName: 'Vice',
    operations: [
      {
        id: 'face',
        name: 'Face',
        kind: 'face',
        toolId: 'em10-flat',
        geometry: { kind: 'rect', x: -27, y: -17, width: 54, height: 34 },
        depthMm: 2,
        stepdownMm: 2,
      },
      {
        id: 'pocket',
        name: 'Pocket',
        kind: 'pocket',
        toolId: 'em6-flat',
        geometry: { kind: 'rect', x: -15, y: -10, width: 30, height: 20 },
        depthMm: 5,
        stepdownMm: 2.5,
        finishingPasses: 1,
      },
      {
        id: 'contour',
        name: 'Contour',
        kind: 'contour',
        toolId: 'em6-flat',
        geometry: { kind: 'rect', x: -25, y: -15, width: 50, height: 30 },
        depthMm: 10,
        stepdownMm: 5,
        tabs: { count: 4, widthMm: 6, heightMm: 1.5 },
      },
      {
        id: 'drill',
        name: 'Drill',
        kind: 'drill',
        toolId: 'drill5',
        geometry: {
          kind: 'points',
          points: [
            [-20, -10],
            [20, -10],
            [20, 10],
            [-20, 10],
          ],
        },
        depthMm: 12,
        drillCycle: 'peck',
        peckMm: 3,
      },
    ],
  };
  const result = generateCamToolpaths({ design, setup, modelBounds });
  const sim = simulateCamToolpaths({ design, setup, result, modelBounds });
  const stock = result.stockBounds;
  const cutting = result.operations.flatMap((op) =>
    op.moves.filter((move) => move.type !== 'rapid'),
  );
  const insideStock = cutting.every(
    (move) =>
      move.x >= stock.min[0] - 6 &&
      move.x <= stock.max[0] + 6 &&
      move.y >= stock.min[1] - 6 &&
      move.y <= stock.max[1] + 6 &&
      // Move Z is WCS-relative (origin at stock top): deepest legal
      // cut is the stock bottom, −(stock height).
      move.z >= stock.min[2] - stock.max[2] - 0.001,
  );
  return [
    booleanCheck({
      id: 'cam.toolpath-bounds',
      harness: 'cam',
      label: 'Cutting moves stay within stock (tool-radius margin)',
      pass: cutting.length > 0 && insideStock,
      expected: 'all cutting moves inside stock XY+6 mm, Z at/above stock bottom (WCS-relative)',
      actual: `${cutting.length} cutting moves, inside=${insideStock}`,
      detail: 'face + pocket + drill canonical setup on 54×34×12 stock',
    }),
    booleanCheck({
      id: 'cam.stock-removal',
      harness: 'cam',
      label: 'Stock-removal volume in (0, stock volume)',
      pass: sim.removedVolumeMm3 > 0 && sim.removedVolumeMm3 < sim.stockVolumeMm3,
      expected: `0 < removed < ${round(sim.stockVolumeMm3)} mm³`,
      actual: `${round(sim.removedVolumeMm3)} mm³ removed`,
      detail: 'heightfield stock simulation of the canonical setup',
    }),
    booleanCheck({
      id: 'cam.no-gouge',
      harness: 'cam',
      label: 'No gouge cells; rapid-in-stock moves reported',
      pass: sim.gougeCells === 0,
      expected: 'gougeCells=0 (rapid-in-stock count surfaced as a warning)',
      actual: `gougeCells=${sim.gougeCells}, rapidInStockMoves=${sim.rapidInStockMoves}`,
      detail: 'toolpaths never cut below the model; rapids ending in stock are counted + warned',
    }),
  ];
}
