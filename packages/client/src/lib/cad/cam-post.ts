import type {
  CadCamBounds,
  CadCamPostId,
  CadCamResult,
  CadCamSetup,
  CadCamSimulation,
  CadCamTool,
  CadDesign,
} from '../cad-types';
import { CAM_MACHINES, camToolsForDesign } from './cam';

/**
 * CAM simulation + post-processing (Fusion parity §13): heightmap stock
 * removal with gouge / holder-collision / rapid-in-stock / fixture
 * checks, G-code posts for Fanuc, Haas, Mazak, GRBL and Marlin
 * (canned drill cycles where the controller supports them, expanded
 * moves where it does not), and an HTML setup sheet. Pure functions
 * over a generated `CadCamResult`.
 */

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(v) ? v : min));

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

export interface CamPostOptions {
  postId?: CadCamPostId | undefined;
  programNumber?: number | undefined;
  comments?: boolean | undefined;
  toolChange?: 'auto' | 'manual' | 'none' | undefined;
  coolant?: boolean | undefined;
}

const fmt = (v: number) => {
  const text = v.toFixed(3).replace(/\.?0+$/, '');
  return text === '-0' ? '0' : text;
};

export function postProcessCam(input: {
  setup: CadCamSetup;
  result: CadCamResult;
  options?: CamPostOptions | undefined;
}): { gcode: string; postId: CadCamPostId; lineCount: number } {
  const machineDef = CAM_MACHINES.find((m) => m.id === input.setup.machineId) ?? CAM_MACHINES[0];
  const postId = input.options?.postId ?? machineDef.postId;
  const comments = input.options?.comments ?? true;
  const toolChange = input.options?.toolChange ?? 'auto';
  const coolant = input.options?.coolant ?? false;
  const paren = postId === 'fanuc' || postId === 'haas' || postId === 'mazak';
  const comment = (text: string) =>
    comments ? (paren ? `(${text.replace(/[()]/g, '')})` : `; ${text}`) : null;
  const lines: string[] = [];
  const push = (line: string | null) => {
    if (line) lines.push(line);
  };
  const program = Math.round(clamp(input.options?.programNumber ?? 1001, 1, 99999));
  const canned = paren; // Fanuc/Haas/Mazak support G81-family cycles.

  if (paren) {
    push('%');
    push(`O${program} ${comment(input.setup.name) ?? ''}`.trim());
  } else push(comment(`${input.setup.name} - ${postId} post`));
  const isLathe = machineDef.kind === 'turn' || machineDef.kind === 'mill-turn';
  push(isLathe ? 'G21 G90 G40 G80' : 'G21 G90 G17 G40 G49 G80');
  if (input.setup.lathe)
    push(
      `G50 S${input.setup.lathe.maxSpindleRpm} ${comment(`chuck ${input.setup.lathe.chuckDiameterMm}mm, stock ${input.setup.lathe.stockDiameterMm}x${input.setup.lathe.stockLengthMm}mm`) ?? ''}`.trim(),
    );
  push(input.setup.wcs.offsetCode ?? 'G54');

  let currentTool: string | null = null;
  for (const op of input.result.operations) {
    push(comment(`${op.name} - ${op.toolName}`));
    if (op.toolId !== currentTool) {
      currentTool = op.toolId;
      if (toolChange === 'auto') push(paren ? `T${op.toolNumber} M6` : `M6 T${op.toolNumber}`);
      else if (toolChange === 'manual') {
        push(comment(`manual tool change: T${op.toolNumber} ${op.toolName}`));
        push('M0');
      }
      push(`S${op.spindleRpm} M3`);
      if (coolant && paren) push('M8');
    }
    const sourceOp = input.setup.operations.find((entry) => entry.id === op.operationId);
    const compensation =
      sourceOp?.compensation === 'control' || sourceOp?.compensation === 'wear'
        ? `G41 D${op.toolNumber}`
        : null;

    if (op.probe && canned) {
      push('G65 P9832 (probe on)');
      for (const macro of op.probe.macros) push(macro);
      push('G65 P9833 (probe off)');
      continue;
    }
    if (op.turning?.cycle === 'thread' && canned) {
      const pitch = op.turning.pitchMm ?? 1.5;
      push(
        `G76 P010060 Q50 R50 (thread ${op.turning.starts ?? 1} start, ${op.turning.infeed ?? 'modified-flank'} infeed)`,
      );
      push(
        `G76 X${fmt(Math.min(...op.moves.filter((m) => m.type !== 'rapid').map((m) => m.x)))} Z${fmt(Math.max(...op.moves.map((m) => m.z)))} P${Math.round(613 * pitch)} Q200 F${pitch}`,
      );
      continue;
    }
    if (op.turning?.cycle === 'transfer') {
      for (const event of op.turning.events ?? []) push(comment(event));
      push('M110 (sub-chuck grip)');
    }
    if (op.drill && canned) {
      const cycleCode =
        op.drill.cycle === 'peck'
          ? 'G83'
          : op.drill.cycle === 'chip-break'
            ? 'G73'
            : op.drill.cycle === 'tap'
              ? 'G84'
              : op.drill.cycle === 'ream' || op.drill.cycle === 'bore'
                ? 'G85'
                : 'G81';
      const first = op.drill.points[0];
      if (!first) continue;
      const q =
        op.drill.cycle === 'peck' || op.drill.cycle === 'chip-break'
          ? ` Q${fmt(op.drill.peckMm ?? 2)}`
          : '';
      push(
        `${cycleCode} X${fmt(first[0])} Y${fmt(first[1])} Z${fmt(op.drill.depthZMm)} R${fmt(op.drill.retractZMm)}${q} F${op.feedMmMin}`,
      );
      for (const [x, y] of op.drill.points.slice(1)) push(`X${fmt(x)} Y${fmt(y)}`);
      push('G80');
      continue;
    }

    let lastFeed: number | null = null;
    let compensationApplied = false;
    const rotary = (move: (typeof op.moves)[number]) =>
      `${move.aDeg !== undefined ? ` A${fmt(move.aDeg)}` : ''}${move.bDeg !== undefined ? ` B${fmt(move.bDeg)}` : ''}${move.cDeg !== undefined ? ` C${fmt(move.cDeg)}` : ''}`;
    const latheOp =
      op.turning !== undefined ||
      op.kind.startsWith('turn-') ||
      op.kind === 'groove-part' ||
      op.kind === 'live-tool' ||
      op.kind === 'subspindle-transfer';
    for (const move of op.moves) {
      const coords = latheOp
        ? `X${fmt(move.x)} Z${fmt(move.z)}`
        : `X${fmt(move.x)} Y${fmt(move.y)} Z${fmt(move.z)}`;
      if (move.type === 'rapid') {
        push(`G0 ${coords}${rotary(move)}`);
        continue;
      }
      const feed = move.feedMmMin ?? op.feedMmMin;
      const feedText = feed !== lastFeed ? ` F${Math.round(feed)}` : '';
      lastFeed = feed;
      const compText = compensation && !compensationApplied ? ` ${compensation}` : '';
      compensationApplied = true;
      push(`G1 ${coords}${rotary(move)}${feedText}${compText}`);
    }
    if (op.turning?.cycle === 'transfer') push('M111 (part eject)');
    if (compensation) push('G40');
  }

  if (coolant && paren) push('M9');
  push('M5');
  if (paren) {
    push('G91 G28 Z0');
    push('G90');
    push('M30');
    push('%');
  } else push('M2');
  return { gcode: `${lines.join('\n')}\n`, postId, lineCount: lines.length };
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function camSetupSheet(input: {
  design: CadDesign;
  setup: CadCamSetup;
  result: CadCamResult;
  simulation?: CadCamSimulation | null;
}): string {
  const tools = camToolsForDesign(input.design);
  const machineDef = CAM_MACHINES.find((m) => m.id === input.setup.machineId) ?? CAM_MACHINES[0];
  const stock = input.result.stockBounds;
  const size = [0, 1, 2]
    .map((axis) => ((stock.max[axis] ?? 0) - (stock.min[axis] ?? 0)).toFixed(1))
    .join(' × ');
  const usedTools = [...new Map(input.result.operations.map((op) => [op.toolId, op])).values()];
  const toolRows = usedTools
    .map((op) => {
      const toolDef = tools.find((t) => t.id === op.toolId);
      return `<tr><td>T${op.toolNumber}</td><td>${escapeHtml(op.toolName)}</td><td>${toolDef?.diameterMm ?? '-'} mm</td><td>${toolDef?.flutes ?? '-'}</td><td>${toolDef?.stickOutMm ?? '-'} mm</td></tr>`;
    })
    .join('');
  const opRows = input.result.operations
    .map(
      (op) =>
        `<tr><td>${escapeHtml(op.name)}</td><td>${op.kind}</td><td>T${op.toolNumber}</td><td>${op.spindleRpm} rpm</td><td>${op.feedMmMin} mm/min</td><td>${(op.timeSeconds / 60).toFixed(2)} min</td></tr>`,
    )
    .join('');
  const sim = input.simulation
    ? `<p>Stock removed: ${(input.simulation.removedVolumeMm3 / 1000).toFixed(2)} cm³ (${((1 - input.simulation.remainingFraction) * 100).toFixed(1)}%). Gouge cells: ${input.simulation.gougeCells}. Holder collisions: ${input.simulation.holderCollisions}.</p>`
    : '';
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>Setup sheet - ${escapeHtml(input.setup.name)}</title>
<style>body{font-family:system-ui,sans-serif;margin:2rem;color:#111}table{border-collapse:collapse;margin:1rem 0}td,th{border:1px solid #ccc;padding:4px 10px;text-align:left}</style></head>
<body><h1>Setup sheet: ${escapeHtml(input.setup.name)}</h1>
<p>Machine: ${escapeHtml(machineDef.name)} (${machineDef.axes}-axis, ${machineDef.postId} post) · Material: ${escapeHtml(input.setup.materialId)} · Stock: ${size} mm (${input.setup.stock.kind}) · WCS origin: ${input.setup.wcs.originMm.join(', ')} · Fixture: ${escapeHtml(input.setup.fixtureName ?? '-')}</p>
<p>Total machining time: ${(input.result.totalTimeSeconds / 60).toFixed(2)} min · Tool changes: ${input.result.toolChanges}</p>
${sim}
<h2>Tools</h2><table><tr><th>Tool</th><th>Name</th><th>Diameter</th><th>Flutes</th><th>Stick-out</th></tr>${toolRows}</table>
<h2>Operations</h2><table><tr><th>Name</th><th>Type</th><th>Tool</th><th>Spindle</th><th>Feed</th><th>Time</th></tr>${opRows}</table>
</body></html>`;
}
