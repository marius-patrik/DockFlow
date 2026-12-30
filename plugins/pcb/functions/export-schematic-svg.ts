import { esc } from './interchange-esc';
import { f3 } from './interchange-f3';
import type { OutputFile } from './manufacturing';
import { placedPins, type Schematic, symbolDefFor } from './schematic';

/* ------------------------------------------------------------------ */
export function exportSchematicSvg(schematic: Schematic): OutputFile {
  const items: string[] = [];
  const allPoints: Array<[number, number]> = [];
  for (const wire of schematic.wires) {
    allPoints.push(...wire.points);
    items.push(
      `<polyline points="${wire.points.map((p) => `${f3(p[0])},${f3(p[1])}`).join(' ')}" fill="none" stroke="#008000" stroke-width="0.25"/>`,
    );
  }
  for (const placed of schematic.symbols) {
    const def = symbolDefFor(schematic, placed.libId);
    allPoints.push([placed.x - 8, placed.y - 8], [placed.x + 8, placed.y + 8]);
    if (def) {
      for (const graphic of def.graphics) {
        if (graphic.type === 'rectangle') {
          items.push(
            `<rect x="${f3(placed.x + Math.min(graphic.x1, graphic.x2))}" y="${f3(placed.y - Math.max(graphic.y1, graphic.y2))}" width="${f3(Math.abs(graphic.x2 - graphic.x1))}" height="${f3(Math.abs(graphic.y2 - graphic.y1))}" fill="none" stroke="#840000" stroke-width="0.25"/>`,
          );
        } else if (graphic.type === 'line') {
          items.push(
            `<polyline points="${graphic.points.map((p) => `${f3(placed.x + p[0])},${f3(placed.y - p[1])}`).join(' ')}" fill="none" stroke="#840000" stroke-width="0.25"/>`,
          );
        } else if (graphic.type === 'circle') {
          items.push(
            `<circle cx="${f3(placed.x + graphic.x)}" cy="${f3(placed.y - graphic.y)}" r="${f3(graphic.radius)}" fill="none" stroke="#840000" stroke-width="0.25"/>`,
          );
        }
      }
      for (const pin of placedPins(schematic, placed)) {
        items.push(`<circle cx="${f3(pin.x)}" cy="${f3(pin.y)}" r="0.4" fill="#840000"/>`);
      }
    }
    items.push(
      `<text x="${f3(placed.x + 3)}" y="${f3(placed.y - 2)}" font-size="2.5" fill="#0000c8">${esc(placed.reference)}</text>`,
      `<text x="${f3(placed.x + 3)}" y="${f3(placed.y + 1.5)}" font-size="2.5" fill="#008484">${esc(placed.value)}</text>`,
    );
  }
  for (const label of schematic.labels) {
    allPoints.push([label.x, label.y]);
    items.push(
      `<text x="${f3(label.x)}" y="${f3(label.y - 0.5)}" font-size="2.5" fill="#000000">${esc(label.text)}</text>`,
    );
  }
  for (const junction of schematic.junctions) {
    items.push(`<circle cx="${f3(junction.x)}" cy="${f3(junction.y)}" r="0.6" fill="#008000"/>`);
  }
  const xs = allPoints.map((p) => p[0]);
  const ys = allPoints.map((p) => p[1]);
  const minX = Math.min(0, ...xs) - 5;
  const minY = Math.min(0, ...ys) - 5;
  const width = Math.max(...xs, 100) - minX + 5;
  const height = Math.max(...ys, 80) - minY + 5;
  return {
    filename: 'schematic.svg',
    content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f3(minX)} ${f3(minY)} ${f3(width)} ${f3(height)}" width="${f3(width)}mm" height="${f3(height)}mm">\n<title>Schematic</title>\n<rect x="${f3(minX)}" y="${f3(minY)}" width="${f3(width)}" height="${f3(height)}" fill="#ffffff"/>\n${items.join('\n')}\n</svg>\n`,
  };
}
