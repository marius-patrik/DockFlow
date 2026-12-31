import { type Board, LAYER_COLOURS, padPosition } from './board';
import { esc } from './interchange-esc';
import { f3 } from './interchange-f3';
import type { OutputFile } from './manufacturing';
import { boardOutline } from './view3d';

export function exportBoardSvg(board: Board): OutputFile {
  const outline = boardOutline(board);
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const minX = Math.min(...xs) - 2;
  const minY = Math.min(...ys) - 2;
  const width = Math.max(...xs) - minX + 2;
  const height = Math.max(...ys) - minY + 2;
  const items: string[] = [
    `<polygon points="${outline.map((p) => `${f3(p[0])},${f3(p[1])}`).join(' ')}" fill="#123524" stroke="${LAYER_COLOURS['Edge.Cuts']}" stroke-width="0.2"/>`,
  ];
  for (const zone of board.zones) {
    items.push(
      `<polygon points="${zone.polygon.map((p) => `${f3(p[0])},${f3(p[1])}`).join(' ')}" fill="${LAYER_COLOURS[zone.layer] ?? '#888'}" fill-opacity="0.35"/>`,
    );
  }
  for (const track of board.tracks) {
    items.push(
      `<line x1="${f3(track.start[0])}" y1="${f3(track.start[1])}" x2="${f3(track.end[0])}" y2="${f3(track.end[1])}" stroke="${LAYER_COLOURS[track.layer] ?? '#888'}" stroke-width="${f3(track.width)}" stroke-linecap="round"/>`,
    );
  }
  for (const fp of board.footprints) {
    for (const pad of fp.pads) {
      const [x, y] = padPosition(fp, pad);
      items.push(
        pad.shape === 'circle'
          ? `<circle cx="${f3(x)}" cy="${f3(y)}" r="${f3(pad.width / 2)}" fill="#c8a028"/>`
          : `<rect x="${f3(x - pad.width / 2)}" y="${f3(y - pad.height / 2)}" width="${f3(pad.width)}" height="${f3(pad.height)}" fill="#c8a028"/>`,
      );
      if (pad.drill) {
        items.push(`<circle cx="${f3(x)}" cy="${f3(y)}" r="${f3(pad.drill / 2)}" fill="#000"/>`);
      }
    }
    items.push(
      `<text x="${f3(fp.x)}" y="${f3(fp.y - fp.courtyardHeight / 2 - 0.5)}" font-size="1.5" text-anchor="middle" fill="#ffffff">${esc(fp.reference)}</text>`,
    );
  }
  for (const via of board.vias) {
    items.push(
      `<circle cx="${f3(via.x)}" cy="${f3(via.y)}" r="${f3(via.size / 2)}" fill="#c8a028"/><circle cx="${f3(via.x)}" cy="${f3(via.y)}" r="${f3(via.drill / 2)}" fill="#000"/>`,
    );
  }
  for (const graphic of board.graphics.filter((g) => g.layer.endsWith('SilkS'))) {
    if (graphic.kind === 'text') {
      items.push(
        `<text x="${f3(graphic.start[0])}" y="${f3(graphic.start[1])}" font-size="1.5" fill="#fff">${esc(graphic.text ?? '')}</text>`,
      );
    } else if (graphic.kind === 'line') {
      items.push(
        `<line x1="${f3(graphic.start[0])}" y1="${f3(graphic.start[1])}" x2="${f3(graphic.end[0])}" y2="${f3(graphic.end[1])}" stroke="#fff" stroke-width="${f3(graphic.width)}"/>`,
      );
    }
  }
  return {
    filename: 'board.svg',
    content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f3(minX)} ${f3(minY)} ${f3(width)} ${f3(height)}" width="${f3(width)}mm" height="${f3(height)}mm">\n<title>Board</title>\n${items.join('\n')}\n</svg>\n`,
  };
}
