import type { CadCamPostId, CadCamResult, CadCamSetup } from '../cad-types';
import { CAM_MACHINES } from './cam';
import type { CamPostOptions } from './cam-post';
import { clamp } from './cam-post-clamp';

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
