import type { OutputFile } from '@dockflow/lib/pcb/manufacturing';
import { pdfFromDrawItems } from '@dockflow/lib/pcb/pdf-from-draw-items';
import type { Schematic } from '@dockflow/lib/pcb/schematic';
import { esc } from '@dockflow/lib/pcb/schematic-graphics/esc';
import { f3 } from '@dockflow/lib/pcb/schematic-graphics/f3';
import { pageDimensions } from '@dockflow/lib/pcb/schematic-graphics/page-dimensions';
import type { PlotSheetOptions } from '@dockflow/lib/pcb/schematic-graphics/plot-sheet-options';
import { sheetItems } from '@dockflow/lib/pcb/schematic-graphics/sheet-items';

export function plotSchematic(schematic: Schematic, options: PlotSheetOptions): OutputFile[] {
  const colour = options.colour !== false;
  const scale = Math.max(0.1, Math.min(10, options.scale ?? 1));
  const sheets: Array<[string, Schematic]> =
    options.scope === 'all'
      ? [['root', schematic], ...Object.entries(schematic.subsheets)]
      : [['root', schematic]];
  return sheets.map(([name, sheet]) => {
    const { width, height } = pageDimensions(sheet.pageSetup);
    const items = sheetItems(sheet, colour);
    const base = name.replace(/\.kicad_sch$/, '').replaceAll(/[^\w-]+/g, '_');
    if (options.format === 'svg') {
      const body = items
        .map((item) => {
          if (item.kind === 'text')
            return `<text x="${f3((item.points[0] ?? [0, 0])[0])}" y="${f3((item.points[0] ?? [0, 0])[1])}" font-size="${f3(item.size ?? 1.27)}" fill="${item.color}">${esc(item.text ?? '')}</text>`;
          if (item.kind === 'circle')
            return `<circle cx="${f3((item.points[0] ?? [0, 0])[0])}" cy="${f3((item.points[0] ?? [0, 0])[1])}" r="${f3(item.width)}" fill="${item.filled ? item.color : 'none'}" stroke="${item.color}" stroke-width="0.15"/>`;
          if (item.kind === 'rect')
            return `<rect x="${f3((item.points[0] ?? [0, 0])[0])}" y="${f3((item.points[0] ?? [0, 0])[1])}" width="${f3((item.points[1] ?? [0, 0])[0] - (item.points[0] ?? [0, 0])[0])}" height="${f3((item.points[1] ?? [0, 0])[1] - (item.points[0] ?? [0, 0])[1])}" fill="${item.filled ? item.color : 'none'}" stroke="${item.color}" stroke-width="${f3(item.width)}"/>`;
          return `<polyline points="${item.points.map(([x, y]) => `${f3(x)},${f3(y)}`).join(' ')}" fill="none" stroke="${item.color}" stroke-width="${f3(item.width)}"/>`;
        })
        .join('\n');
      return {
        filename: `${base}.svg`,
        content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f3(width)} ${f3(height)}" width="${f3(width * scale)}mm" height="${f3(height * scale)}mm">\n<title>Schematic ${esc(name)}</title>\n<rect width="${f3(width)}" height="${f3(height)}" fill="#ffffff"/>\n${body}\n</svg>\n`,
      };
    }
    if (options.format === 'pdf') {
      const content = pdfFromDrawItems(
        `Schematic ${name}`,
        width * scale,
        height * scale,
        (api) => {
          for (const item of items) {
            if (item.kind === 'text')
              api.text(
                (item.points[0] ?? [0, 0])[0] * scale,
                (item.points[0] ?? [0, 0])[1] * scale,
                (item.size ?? 1.27) * scale,
                item.text ?? '',
              );
            else if (item.kind === 'circle')
              api.circle(
                (item.points[0] ?? [0, 0])[0] * scale,
                (item.points[0] ?? [0, 0])[1] * scale,
                item.width * scale,
                item.filled ?? false,
              );
            else if (item.kind === 'rect')
              api.rect(
                (item.points[0] ?? [0, 0])[0] * scale,
                (item.points[0] ?? [0, 0])[1] * scale,
                ((item.points[1] ?? [0, 0])[0] - (item.points[0] ?? [0, 0])[0]) * scale,
                ((item.points[1] ?? [0, 0])[1] - (item.points[0] ?? [0, 0])[1]) * scale,
                item.filled ?? false,
              );
            else
              for (let i = 1; i < item.points.length; i++)
                api.line(
                  (item.points[i - 1] ?? [0, 0])[0] * scale,
                  (item.points[i - 1] ?? [0, 0])[1] * scale,
                  (item.points[i] ?? [0, 0])[0] * scale,
                  (item.points[i] ?? [0, 0])[1] * scale,
                  item.width * scale,
                );
          }
        },
      );
      return { filename: `${base}.pdf`, content };
    }
    if (options.format === 'dxf') {
      const lines = ['0', 'SECTION', '2', 'ENTITIES'];
      for (const item of items) {
        if (item.kind === 'text')
          lines.push(
            '0',
            'TEXT',
            '8',
            'SCHEMATIC',
            '10',
            f3((item.points[0] ?? [0, 0])[0] * scale),
            '20',
            f3(-(item.points[0] ?? [0, 0])[1] * scale),
            '40',
            f3((item.size ?? 1.27) * scale),
            '1',
            item.text ?? '',
          );
        else if (item.kind === 'circle')
          lines.push(
            '0',
            'CIRCLE',
            '8',
            'SCHEMATIC',
            '10',
            f3((item.points[0] ?? [0, 0])[0] * scale),
            '20',
            f3(-(item.points[0] ?? [0, 0])[1] * scale),
            '40',
            f3(item.width * scale),
          );
        else {
          const pts =
            item.kind === 'rect'
              ? ([
                  item.points[0],
                  [(item.points[1] ?? [0, 0])[0], (item.points[0] ?? [0, 0])[1]],
                  item.points[1],
                  [(item.points[0] ?? [0, 0])[0], (item.points[1] ?? [0, 0])[1]],
                  item.points[0],
                ] as Array<[number, number]>)
              : item.points;
          for (let i = 1; i < pts.length; i++)
            lines.push(
              '0',
              'LINE',
              '8',
              'SCHEMATIC',
              '10',
              f3((pts[i - 1] ?? [0, 0])[0] * scale),
              '20',
              f3(-(pts[i - 1] ?? [0, 0])[1] * scale),
              '11',
              f3((pts[i] ?? [0, 0])[0] * scale),
              '21',
              f3(-(pts[i] ?? [0, 0])[1] * scale),
            );
        }
      }
      lines.push('0', 'ENDSEC', '0', 'EOF', '');
      return { filename: `${base}.dxf`, content: lines.join('\n') };
    }
    if (options.format === 'hpgl') {
      const u = (v: number) => Math.round(v * scale * 40);
      const lines = ['IN;', 'SP1;'];
      for (const item of items) {
        if (item.kind === 'text')
          lines.push(
            `PU${u((item.points[0] ?? [0, 0])[0])},${u(height - (item.points[0] ?? [0, 0])[1])};LB${(item.text ?? '').replaceAll(';', ',')}\x03`,
          );
        else if (item.kind === 'circle')
          lines.push(
            `PU${u((item.points[0] ?? [0, 0])[0])},${u(height - (item.points[0] ?? [0, 0])[1])};CI${u(item.width)};`,
          );
        else {
          const pts =
            item.kind === 'rect'
              ? ([
                  item.points[0],
                  [(item.points[1] ?? [0, 0])[0], (item.points[0] ?? [0, 0])[1]],
                  item.points[1],
                  [(item.points[0] ?? [0, 0])[0], (item.points[1] ?? [0, 0])[1]],
                  item.points[0],
                ] as Array<[number, number]>)
              : item.points;
          if (pts.length)
            lines.push(
              `PU${u((pts[0] ?? [0, 0])[0])},${u(height - (pts[0] ?? [0, 0])[1])};PD${pts
                .slice(1)
                .map(([x, y]) => `${u(x)},${u(height - y)}`)
                .join(',')};PU;`,
            );
        }
      }
      lines.push('SP0;', '');
      return { filename: `${base}.hpgl`, content: lines.join('\n') };
    }
    const pt = 72 / 25.4;
    const lines = ['%!PS-Adobe-3.0', `%%Title: Schematic ${name}`, '0 setgray'];
    for (const item of items) {
      if (item.kind === 'text')
        lines.push(
          `/Helvetica findfont ${f3((item.size ?? 1.27) * scale * pt)} scalefont setfont`,
          `${f3((item.points[0] ?? [0, 0])[0] * scale * pt)} ${f3((height - (item.points[0] ?? [0, 0])[1]) * scale * pt)} moveto (${(item.text ?? '').replaceAll(/[()\\]/g, '')}) show`,
        );
      else if (item.kind === 'circle')
        lines.push(
          'newpath',
          `${f3((item.points[0] ?? [0, 0])[0] * scale * pt)} ${f3((height - (item.points[0] ?? [0, 0])[1]) * scale * pt)} ${f3(item.width * scale * pt)} 0 360 arc`,
          item.filled ? 'fill' : 'stroke',
        );
      else {
        const pts =
          item.kind === 'rect'
            ? ([
                item.points[0],
                [(item.points[1] ?? [0, 0])[0], (item.points[0] ?? [0, 0])[1]],
                item.points[1],
                [(item.points[0] ?? [0, 0])[0], (item.points[1] ?? [0, 0])[1]],
              ] as Array<[number, number]>)
            : item.points;
        if (pts.length)
          lines.push(
            'newpath',
            ...pts.map(
              ([x, y], i) =>
                `${f3(x * scale * pt)} ${f3((height - y) * scale * pt)} ${i === 0 ? 'moveto' : 'lineto'}`,
            ),
            ...(item.kind === 'rect' ? ['closepath'] : []),
            'stroke',
          );
      }
    }
    lines.push('showpage', '%%EOF', '');
    return { filename: `${base}.ps`, content: lines.join('\n') };
  });
}
