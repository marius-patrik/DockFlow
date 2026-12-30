import { newUuid, type Schematic, symbolDefFor } from './schematic';
import type { DesignBlock, DesignBlockScope } from './schematic-design-blocks';
import { esc } from './schematic-design-blocks-esc';
import { shiftGraphic } from './schematic-design-blocks-shift-graphic';
import type { SymbolDef } from './symbol-library';

function blockPreview(block: Omit<DesignBlock, 'previewSvg'>): string {
  const width = Math.max(block.bounds.width, 10);
  const height = Math.max(block.bounds.height, 10);
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${width + 4} ${height + 4}">`,
    `<rect x="-2" y="-2" width="${width + 4}" height="${height + 4}" fill="white"/>`,
  ];
  for (const wire of block.wires)
    parts.push(
      `<polyline points="${wire.points.map(([x, y]) => `${x},${y}`).join(' ')}" fill="none" stroke="#008000" stroke-width="0.3"/>`,
    );
  for (const symbol of block.symbols)
    parts.push(
      `<rect x="${symbol.x - 3}" y="${symbol.y - 3}" width="6" height="6" fill="#ffffc2" stroke="#840000" stroke-width="0.3"/>` +
        `<text x="${symbol.x + 3.5}" y="${symbol.y}" font-size="2.4" fill="#840000">${esc(symbol.reference)}</text>` +
        `<text x="${symbol.x + 3.5}" y="${symbol.y + 3}" font-size="2.4" fill="#006464">${esc(symbol.value)}</text>`,
    );
  for (const label of block.labels)
    parts.push(
      `<text x="${label.x}" y="${label.y}" font-size="2.4" fill="#000000">${esc(label.text)}</text>`,
    );
  parts.push('</svg>');
  return parts.join('');
}

export function createDesignBlock(
  schematic: Schematic,
  uuids: string[],
  options: { name: string; description?: string; scope?: DesignBlockScope },
): DesignBlock {
  const ids = new Set(uuids);
  const all = ids.size === 0;
  const pick = <T extends { uuid: string }>(items: T[]) =>
    all ? items : items.filter((item) => ids.has(item.uuid));
  const symbols = pick(schematic.symbols);
  const wires = pick(schematic.wires);
  const labels = pick(schematic.labels);
  const junctions = pick(schematic.junctions);
  const noConnects = pick(schematic.noConnects);
  const graphics = pick(schematic.graphics);
  const points: Array<[number, number]> = [
    ...symbols.map((s) => [s.x, s.y] as [number, number]),
    ...wires.flatMap((w) => w.points),
    ...labels.map((l) => [l.x, l.y] as [number, number]),
    ...junctions.map((j) => [j.x, j.y] as [number, number]),
  ];
  const minX = points.length ? Math.min(...points.map(([x]) => x)) : 0;
  const minY = points.length ? Math.min(...points.map(([, y]) => y)) : 0;
  const maxX = points.length ? Math.max(...points.map(([x]) => x)) : 0;
  const maxY = points.length ? Math.max(...points.map(([, y]) => y)) : 0;
  const embeddedSymbols: SymbolDef[] = [];
  for (const symbol of symbols) {
    const def = symbolDefFor(schematic, symbol.libId);
    if (def && !embeddedSymbols.some((entry) => entry.libId === def.libId))
      embeddedSymbols.push(structuredClone(def));
  }
  const instanceFields: Record<string, string[]> = {};
  for (const symbol of symbols)
    instanceFields[symbol.reference] = [
      'Value',
      'Footprint',
      'Datasheet',
      ...(symbol.fields ?? []).map((field) => field.name),
    ];
  const block: Omit<DesignBlock, 'previewSvg'> = {
    id: newUuid(),
    name: options.name.trim() || 'Design block',
    description: options.description ?? '',
    scope: options.scope ?? 'project',
    createdAt: new Date().toISOString(),
    bounds: { width: maxX - minX, height: maxY - minY },
    symbols: symbols.map((s) => ({
      ...structuredClone(s),
      x: s.x - minX,
      y: s.y - minY,
    })),
    wires: wires.map((w) => ({
      ...structuredClone(w),
      points: w.points.map(([x, y]) => [x - minX, y - minY] as [number, number]),
    })),
    labels: labels.map((l) => ({ ...structuredClone(l), x: l.x - minX, y: l.y - minY })),
    junctions: junctions.map((j) => ({ ...j, x: j.x - minX, y: j.y - minY })),
    noConnects: noConnects.map((n) => ({ ...n, x: n.x - minX, y: n.y - minY })),
    graphics: graphics.map((g) => shiftGraphic(g, -minX, -minY)),
    embeddedSymbols,
    instanceFields,
  };
  return { ...block, previewSvg: blockPreview(block) };
}
