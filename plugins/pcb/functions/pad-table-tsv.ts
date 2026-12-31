import type { EditableFootprint } from './footprint-editor';

export function padTableTsv(footprint: EditableFootprint): string {
  const header = 'number\ttype\tshape\tx\ty\tangle\twidth\theight\tdrill\tlayers';
  const rows = footprint.pads.map((pad) =>
    [
      pad.number,
      pad.type,
      pad.shape,
      pad.x,
      pad.y,
      pad.angle,
      pad.width,
      pad.height,
      pad.drillOval ? `${pad.drillOval[0]}x${pad.drillOval[1]}` : (pad.drill ?? ''),
      pad.layers.join(' '),
    ].join('\t'),
  );
  return [header, ...rows].join('\n');
}
