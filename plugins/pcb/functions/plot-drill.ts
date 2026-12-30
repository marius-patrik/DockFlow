import { type Board, padPosition } from './board';
import type { DrillHole, DrillOptions, ExcellonOptions, OutputFile } from './manufacturing';
import { round3 } from './manufacturing-round3';

function drillHoles(board: Board): DrillHole[] {
  const holes: DrillHole[] = [];
  for (const via of board.vias)
    holes.push({ x: via.x, y: via.y, diameter: via.drill, plated: true });
  for (const footprint of board.footprints) {
    for (const pad of footprint.pads) {
      if (!pad.drill) continue;
      const [x, y] = padPosition(footprint, pad);
      holes.push({ x, y, diameter: pad.drill, plated: pad.type === 'thru_hole' });
    }
  }
  return holes;
}

function excellon(
  holes: DrillHole[],
  plated: boolean | null,
  options: ExcellonOptions = {},
): string {
  const selected = holes.filter((hole) => plated === null || hole.plated === plated);
  const tools = [...new Set(selected.map((hole) => round3(hole.diameter)))].sort((a, b) => a - b);
  const inch = options.units === 'inch';
  const scale = inch ? 1 / 25.4 : 1;
  const decimals = inch ? 4 : 3;
  const format = (value: number) => {
    const fixed = (value * scale).toFixed(decimals);
    if (options.zeros === 'suppress-leading') return fixed.replace(/^(-?)0+/, '$1');
    if (options.zeros === 'suppress-trailing') return fixed.replace(/\.?0+$/, '');
    return fixed;
  };
  const zeroCode =
    options.zeros === 'suppress-leading'
      ? 'LZ'
      : options.zeros === 'suppress-trailing'
        ? 'TZ'
        : 'DECIMAL';
  const lines = options.minimalHeader
    ? ['M48', inch ? `INCH,${zeroCode}` : `METRIC,${zeroCode}`]
    : [
        'M48',
        ';DRILL file {Dockflow} date ' + new Date().toISOString(),
        `;FORMAT=${inch ? '2:4' : '3:3'} / absolute / ${inch ? 'inch' : 'metric'} / ${options.zeros ?? 'decimal'}`,
        'FMAT,2',
        inch ? `INCH,${zeroCode},00.0000` : `METRIC,${zeroCode},000.000`,
      ];
  tools.forEach((diameter, index) => {
    lines.push(`T${index + 1}C${(diameter * scale).toFixed(decimals)}`);
  });
  lines.push('%', 'G90', 'G05');
  const [ox, oy] = options.origin ?? [0, 0];
  tools.forEach((diameter, index) => {
    lines.push(`T${index + 1}`);
    for (const hole of selected.filter((h) => round3(h.diameter) === diameter)) {
      lines.push(`X${format(hole.x - ox)}Y${format(-(hole.y - oy))}`);
    }
  });
  lines.push('T0', 'M30', '');
  return lines.join('\n');
}

export function plotDrill(board: Board, options: DrillOptions = {}): OutputFile[] {
  const project = options.projectName ?? 'dockflow';
  const holes = drillHoles(board);
  if (options.separate === false) {
    return [{ filename: `${project}.drl`, content: excellon(holes, null, options) }];
  }
  return [
    { filename: `${project}-PTH.drl`, content: excellon(holes, true, options) },
    { filename: `${project}-NPTH.drl`, content: excellon(holes, false, options) },
  ];
}
