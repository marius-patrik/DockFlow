import type { Board } from './board';
import { GerberWriter, type OutputFile, type PositionOptions } from './manufacturing';
import { csvCell } from './manufacturing-csv-cell';

/** Pick-and-place position file (KiCad column order). */
export function positionFile(board: Board, options: PositionOptions = {}): OutputFile {
  const side = options.side ?? 'both';
  const scale = options.units === 'inch' ? 1 / 25.4 : 1;
  const dnp = new Set(options.dnpReferences ?? []);
  const rows = board.footprints
    .filter((fp) => !fp.reference.startsWith('#'))
    .filter((fp) => options.excludeDnp === false || !dnp.has(fp.reference))
    .filter((fp) => side === 'both' || (side === 'top') === (fp.layer !== 'B.Cu'))
    .filter((fp) => !options.smdOnly || fp.pads.every((pad) => pad.type === 'smd'))
    .sort((a, b) => a.reference.localeCompare(b.reference, undefined, { numeric: true }))
    .map((fp) => [
      fp.reference,
      fp.value,
      fp.libId.split(':').pop() ?? fp.libId,
      (fp.x * scale).toFixed(4),
      (-fp.y * scale).toFixed(4),
      ((fp.angle % 360) + 360) % 360,
      fp.layer === 'B.Cu' ? 'bottom' : 'top',
    ]);
  if (options.format === 'gerber') {
    const writer = new GerberWriter();
    for (const row of rows) {
      writer.flash('rect', 1, 1, Number(row[3]) / scale, -Number(row[4]) / scale);
    }
    const header = `%TF.FileFunction,Component,${side === 'bottom' ? 'Bot' : 'Top'}*%\n%TF.Variant,${options.variant ?? 'default'}*%\n`;
    const comments = rows
      .map((row) => `G04 ${row[0]} ${row[1]} ${row[2]} rot=${row[5]} side=${row[6]}*`)
      .join('\n');
    return {
      filename: 'positions.gbr',
      content: `${header}${comments}\n${writer.render('Component')}`,
    };
  }
  if (options.format === 'ascii') {
    const header = 'Ref     Val       Package              PosX       PosY       Rot  Side';
    const body = rows.map(
      (row) =>
        `${String(row[0]).padEnd(8)}${String(row[1]).padEnd(10)}${String(row[2]).padEnd(21)}${String(row[3]).padStart(9)}  ${String(row[4]).padStart(9)}  ${String(row[5]).padStart(5)}  ${row[6]}`,
    );
    return { filename: 'positions.pos', content: [header, ...body, ''].join('\n') };
  }
  const header = ['Ref', 'Val', 'Package', 'PosX', 'PosY', 'Rot', 'Side'];
  const content = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
  return { filename: 'positions.csv', content: `${content}\n` };
}
