/**
 * Schematic graphics, page setup and plot (slice 32): text/text boxes,
 * graphic shapes, images, tables, drawing-sheet frame + title block, and
 * SVG/PDF/DXF/HPGL/PostScript schematic plots. Pure functions; KiCad node
 * heads round-trip through parse/serialize in schematic.ts.
 */

import type { OutputFile } from './manufacturing';
import { pdfFromDrawItems } from './manufacturing-plots';
import type { Schematic } from './schematic';
import {
  atom,
  childList,
  childLists,
  formatNumber,
  headOf,
  list,
  type SList,
  scalarAt,
  str,
} from './sexpr';

export interface GraphicTextStyle {
  fontSize?: number | undefined;
  bold?: boolean | undefined;
  italic?: boolean | undefined;
  color?: string | undefined;
  justify?: 'left' | 'center' | 'right' | undefined;
}
export interface GraphicStroke {
  width?: number | undefined;
  type?: string | undefined;
  color?: string | undefined;
}
export interface GraphicFill {
  type?: 'none' | 'outline' | 'background' | 'color' | undefined;
  color?: string | undefined;
}
export interface TableCell {
  text: string;
  colSpan?: number | undefined;
  rowSpan?: number | undefined;
  style?: GraphicTextStyle | undefined;
  href?: string | undefined;
}
export type SchematicGraphic =
  | ({
      uuid: string;
      kind: 'text';
      text: string;
      x: number;
      y: number;
      angle?: number | undefined;
      href?: string | undefined;
    } & GraphicTextStyle)
  | ({
      uuid: string;
      kind: 'text_box';
      text: string;
      x: number;
      y: number;
      width: number;
      height: number;
      angle?: number | undefined;
      href?: string | undefined;
      stroke?: GraphicStroke | undefined;
      fill?: GraphicFill | undefined;
    } & GraphicTextStyle)
  | {
      uuid: string;
      kind: 'polyline' | 'bezier';
      points: Array<[number, number]>;
      stroke?: GraphicStroke | undefined;
      fill?: GraphicFill | undefined;
    }
  | {
      uuid: string;
      kind: 'rectangle';
      x: number;
      y: number;
      width: number;
      height: number;
      stroke?: GraphicStroke | undefined;
      fill?: GraphicFill | undefined;
    }
  | {
      uuid: string;
      kind: 'circle';
      x: number;
      y: number;
      radius: number;
      stroke?: GraphicStroke | undefined;
      fill?: GraphicFill | undefined;
    }
  | {
      uuid: string;
      kind: 'arc';
      start: [number, number];
      mid: [number, number];
      end: [number, number];
      stroke?: GraphicStroke | undefined;
      fill?: GraphicFill | undefined;
    }
  | {
      uuid: string;
      kind: 'image';
      x: number;
      y: number;
      scale: number;
      widthPx: number;
      heightPx: number;
      opacity?: number | undefined;
      data: string;
    }
  | {
      uuid: string;
      kind: 'table';
      x: number;
      y: number;
      columnWidths: number[];
      rowHeights: number[];
      cells: TableCell[];
      stroke?: GraphicStroke | undefined;
    };

export interface TitleBlockFields {
  title: string;
  date: string;
  revision: string;
  company: string;
  comments: string[];
}
export interface PageSetup {
  paper: string;
  portrait: boolean;
  marginsMm: number;
  titleBlock: TitleBlockFields;
}
export const PAPER_SIZES_MM: Record<string, [number, number]> = {
  A5: [210, 148.5],
  A4: [297, 210],
  A3: [420, 297],
  A2: [594, 420],
  A1: [841, 594],
  A0: [1189, 841],
  Letter: [279.4, 215.9],
  Legal: [355.6, 215.9],
  Tabloid: [431.8, 279.4],
  Ledger: [431.8, 279.4],
};
export function defaultPageSetup(paper = 'A4'): PageSetup {
  return {
    paper: PAPER_SIZES_MM[paper] ? paper : 'A4',
    portrait: false,
    marginsMm: 10,
    titleBlock: { title: '', date: '', revision: '', company: '', comments: [] },
  };
}
export function normalizePageSetup(input: Partial<PageSetup> | undefined, paper = 'A4'): PageSetup {
  const base = defaultPageSetup(input?.paper ?? paper);
  const tb = input?.titleBlock;
  return {
    paper: base.paper,
    portrait: input?.portrait === true,
    marginsMm: Math.max(0, Math.min(50, Number(input?.marginsMm) || 10)),
    titleBlock: {
      title: String(tb?.title ?? ''),
      date: String(tb?.date ?? ''),
      revision: String(tb?.revision ?? ''),
      company: String(tb?.company ?? ''),
      comments: Array.isArray(tb?.comments) ? tb.comments.slice(0, 9).map(String) : [],
    },
  };
}
export function pageDimensions(setup: PageSetup): {
  width: number;
  height: number;
  printable: { x: number; y: number; width: number; height: number };
} {
  const [w, h] = PAPER_SIZES_MM[setup.paper] ?? PAPER_SIZES_MM.A4;
  const width = setup.portrait ? h : w;
  const height = setup.portrait ? w : h;
  const m = setup.marginsMm;
  return { width, height, printable: { x: m, y: m, width: width - 2 * m, height: height - 2 * m } };
}

/** Drawing-sheet frame: border, zone ticks, title-block cell geometry. */
export function drawingSheetFrame(setup: PageSetup) {
  const { width, height, printable } = pageDimensions(setup);
  const zonesX = Math.max(1, Math.round(printable.width / 50));
  const zonesY = Math.max(1, Math.round(printable.height / 50));
  const tbW = Math.min(170, printable.width * 0.6);
  const tbH = 32;
  const tbX = printable.x + printable.width - tbW;
  const tbY = printable.y + printable.height - tbH;
  const rows: Array<{
    label: string;
    value: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }> = [];
  const fields: Array<[string, string]> = [
    ['Title', setup.titleBlock.title],
    ['Company', setup.titleBlock.company],
    ['Date', setup.titleBlock.date],
    ['Rev', setup.titleBlock.revision],
    ...setup.titleBlock.comments
      .filter(Boolean)
      .map((c, i): [string, string] => [`Comment ${i + 1}`, c]),
  ];
  fields.forEach(([label, value], i) => {
    rows.push({
      label,
      value,
      x: tbX,
      y: tbY + (tbH / Math.max(fields.length, 1)) * i,
      width: tbW,
      height: tbH / Math.max(fields.length, 1),
    });
  });
  return {
    width,
    height,
    printable,
    zonesX,
    zonesY,
    zoneLabelsX: Array.from({ length: zonesX }, (_, i) => String(i + 1)),
    zoneLabelsY: Array.from({ length: zonesY }, (_, i) => String.fromCharCode(65 + i)),
    titleBlock: { x: tbX, y: tbY, width: tbW, height: tbH, rows },
  };
}

// --- KiCad node parse/serialize -------------------------------------------
const num = (node: SList | undefined, index: number, fallback = 0) => {
  const value = Number(node && scalarAt(node, index));
  return Number.isFinite(value) ? value : fallback;
};
function colorHex(node: SList | undefined): string | undefined {
  if (!node) return undefined;
  const a = num(node, 4);
  if (!a) return undefined;
  const hex = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${hex(num(node, 1))}${hex(num(node, 2))}${hex(num(node, 3))}`;
}
function colorNode(hex: string): SList {
  const v = Number.parseInt(hex.replace('#', ''), 16) || 0;
  return list(atom('color'), atom((v >> 16) & 255), atom((v >> 8) & 255), atom(v & 255), atom(1));
}
function parseEffects(node: SList): GraphicTextStyle {
  const effects = childList(node, 'effects');
  const font = effects ? childList(effects, 'font') : undefined;
  const size = font ? childList(font, 'size') : undefined;
  const justify = effects ? scalarAt(childList(effects, 'justify') ?? effects, 1) : null;
  const color = colorHex(font ? childList(font, 'color') : undefined);
  return {
    ...(size ? { fontSize: num(size, 1, 1.27) } : {}),
    ...(font && childList(font, 'bold') ? { bold: true } : {}),
    ...(font && childList(font, 'italic') ? { italic: true } : {}),
    ...(color ? { color } : {}),
    ...(justify === 'left' || justify === 'center' || justify === 'right' ? { justify } : {}),
  };
}
function effectsNode(style: GraphicTextStyle): SList {
  const size = style.fontSize ?? 1.27;
  return list(
    atom('effects'),
    list(
      atom('font'),
      list(atom('size'), atom(formatNumber(size)), atom(formatNumber(size))),
      ...(style.bold ? [list(atom('bold'), atom('yes'))] : []),
      ...(style.italic ? [list(atom('italic'), atom('yes'))] : []),
      ...(style.color ? [colorNode(style.color)] : []),
    ),
    list(atom('justify'), atom(style.justify ?? 'left')),
  );
}
function parseStroke(node: SList): GraphicStroke | undefined {
  const stroke = childList(node, 'stroke');
  if (!stroke) return undefined;
  const color = colorHex(childList(stroke, 'color'));
  const type = scalarAt(childList(stroke, 'type') ?? stroke, 1);
  return {
    width: num(childList(stroke, 'width'), 1),
    ...(type ? { type } : {}),
    ...(color ? { color } : {}),
  };
}
function strokeNode(stroke?: GraphicStroke): SList {
  return list(
    atom('stroke'),
    list(atom('width'), atom(formatNumber(stroke?.width ?? 0))),
    list(atom('type'), atom(stroke?.type ?? 'default')),
    ...(stroke?.color ? [colorNode(stroke.color)] : []),
  );
}
function parseFill(node: SList): GraphicFill | undefined {
  const fill = childList(node, 'fill');
  if (!fill) return undefined;
  const type = scalarAt(childList(fill, 'type') ?? fill, 1);
  const color = colorHex(childList(fill, 'color'));
  return {
    ...(type === 'none' || type === 'outline' || type === 'background' || type === 'color'
      ? { type }
      : {}),
    ...(color ? { color } : {}),
  };
}
function fillNode(fill?: GraphicFill): SList {
  return list(
    atom('fill'),
    list(atom('type'), atom(fill?.type ?? 'none')),
    ...(fill?.color ? [colorNode(fill.color)] : []),
  );
}
const uuidOf = (node: SList, fallback: string) =>
  scalarAt(childList(node, 'uuid') ?? node, 1) ?? fallback;
const atOf = (node: SList): [number, number, number] => {
  const at = childList(node, 'at');
  return [num(at, 1), num(at, 2), num(at, 3)];
};
const ptsOf = (node: SList): Array<[number, number]> =>
  (childList(node, 'pts') ? childLists(childList(node, 'pts') as SList, 'xy') : []).map(
    (xy) => [num(xy, 1), num(xy, 2)] as [number, number],
  );

export const GRAPHIC_HEADS = new Set([
  'text',
  'text_box',
  'polyline',
  'rectangle',
  'circle',
  'arc',
  'bezier',
  'image',
  'table',
]);

export function parseGraphic(node: SList, fallbackUuid: string): SchematicGraphic | null {
  const head = headOf(node);
  const uuid = uuidOf(node, fallbackUuid);
  const [x, y, angle] = atOf(node);
  if (head === 'text') {
    const href = scalarAt(childList(node, 'href') ?? node, 1);
    return {
      uuid,
      kind: 'text',
      text: scalarAt(node, 1) ?? '',
      x,
      y,
      ...(angle ? { angle } : {}),
      ...(href ? { href } : {}),
      ...parseEffects(node),
    };
  }
  if (head === 'text_box') {
    const size = childList(node, 'size');
    const href = scalarAt(childList(node, 'href') ?? node, 1);
    return {
      uuid,
      kind: 'text_box',
      text: scalarAt(node, 1) ?? '',
      x,
      y,
      width: num(size, 1, 25.4),
      height: num(size, 2, 12.7),
      ...(angle ? { angle } : {}),
      ...(href ? { href } : {}),
      stroke: parseStroke(node),
      fill: parseFill(node),
      ...parseEffects(node),
    };
  }
  if (head === 'polyline' || head === 'bezier') {
    return {
      uuid,
      kind: head,
      points: ptsOf(node),
      stroke: parseStroke(node),
      fill: parseFill(node),
    };
  }
  if (head === 'rectangle') {
    const start = childList(node, 'start');
    const end = childList(node, 'end');
    const sx = num(start, 1);
    const sy = num(start, 2);
    return {
      uuid,
      kind: 'rectangle',
      x: Math.min(sx, num(end, 1)),
      y: Math.min(sy, num(end, 2)),
      width: Math.abs(num(end, 1) - sx),
      height: Math.abs(num(end, 2) - sy),
      stroke: parseStroke(node),
      fill: parseFill(node),
    };
  }
  if (head === 'circle') {
    const center = childList(node, 'center');
    return {
      uuid,
      kind: 'circle',
      x: num(center, 1),
      y: num(center, 2),
      radius: num(childList(node, 'radius'), 1),
      stroke: parseStroke(node),
      fill: parseFill(node),
    };
  }
  if (head === 'arc') {
    const p = (h: string): [number, number] => [
      num(childList(node, h), 1),
      num(childList(node, h), 2),
    ];
    return {
      uuid,
      kind: 'arc',
      start: p('start'),
      mid: p('mid'),
      end: p('end'),
      stroke: parseStroke(node),
      fill: parseFill(node),
    };
  }
  if (head === 'image') {
    const data = scalarAt(childList(node, 'data') ?? node, 1) ?? '';
    return {
      uuid,
      kind: 'image',
      x,
      y,
      scale: num(childList(node, 'scale'), 1, 1) || 1,
      widthPx: num(childList(node, 'width_px'), 1),
      heightPx: num(childList(node, 'height_px'), 1),
      opacity: num(childList(node, 'opacity'), 1, 1),
      data,
    };
  }
  if (head === 'table') {
    const widths = childList(node, 'column_widths');
    const heights = childList(node, 'row_heights');
    const cellsNode = childList(node, 'cells');
    const cells: TableCell[] = (cellsNode ? childLists(cellsNode, 'table_cell') : []).map(
      (cell) => {
        const span = childList(cell, 'span');
        const href = scalarAt(childList(cell, 'href') ?? cell, 1);
        return {
          text: scalarAt(cell, 1) ?? '',
          ...(span && num(span, 1) > 1 ? { colSpan: num(span, 1) } : {}),
          ...(span && num(span, 2) > 1 ? { rowSpan: num(span, 2) } : {}),
          ...(href ? { href } : {}),
          style: parseEffects(cell),
        };
      },
    );
    const nums = (n: SList | undefined) =>
      n ? n.items.slice(1).map((i) => Number(i.kind === 'atom' ? i.value : 0) || 0) : [];
    return {
      uuid,
      kind: 'table',
      x,
      y,
      columnWidths: nums(widths),
      rowHeights: nums(heights),
      cells,
      stroke: parseStroke(node),
    };
  }
  return null;
}

const xy = ([x, y]: [number, number]) =>
  list(atom('xy'), atom(formatNumber(x)), atom(formatNumber(y)));
export function graphicToSexpr(g: SchematicGraphic): SList {
  const uuid = list(atom('uuid'), str(g.uuid));
  if (g.kind === 'text' || g.kind === 'text_box') {
    return list(
      atom(g.kind),
      str(g.text),
      list(atom('at'), atom(formatNumber(g.x)), atom(formatNumber(g.y)), atom(g.angle ?? 0)),
      ...(g.kind === 'text_box'
        ? [
            list(atom('size'), atom(formatNumber(g.width)), atom(formatNumber(g.height))),
            strokeNode(g.stroke),
            fillNode(g.fill),
          ]
        : []),
      ...(g.href ? [list(atom('href'), str(g.href))] : []),
      effectsNode(g),
      uuid,
    );
  }
  if (g.kind === 'polyline' || g.kind === 'bezier') {
    return list(
      atom(g.kind),
      list(atom('pts'), ...g.points.map(xy)),
      strokeNode(g.stroke),
      fillNode(g.fill),
      uuid,
    );
  }
  if (g.kind === 'rectangle') {
    return list(
      atom('rectangle'),
      list(atom('start'), atom(formatNumber(g.x)), atom(formatNumber(g.y))),
      list(atom('end'), atom(formatNumber(g.x + g.width)), atom(formatNumber(g.y + g.height))),
      strokeNode(g.stroke),
      fillNode(g.fill),
      uuid,
    );
  }
  if (g.kind === 'circle') {
    return list(
      atom('circle'),
      list(atom('center'), atom(formatNumber(g.x)), atom(formatNumber(g.y))),
      list(atom('radius'), atom(formatNumber(g.radius))),
      strokeNode(g.stroke),
      fillNode(g.fill),
      uuid,
    );
  }
  if (g.kind === 'arc') {
    const p = (h: string, v: [number, number]) =>
      list(atom(h), atom(formatNumber(v[0])), atom(formatNumber(v[1])));
    return list(
      atom('arc'),
      p('start', g.start),
      p('mid', g.mid),
      p('end', g.end),
      strokeNode(g.stroke),
      fillNode(g.fill),
      uuid,
    );
  }
  if (g.kind === 'image') {
    return list(
      atom('image'),
      list(atom('at'), atom(formatNumber(g.x)), atom(formatNumber(g.y))),
      list(atom('scale'), atom(formatNumber(g.scale))),
      ...(g.widthPx
        ? [list(atom('width_px'), atom(g.widthPx)), list(atom('height_px'), atom(g.heightPx))]
        : []),
      ...(g.opacity !== undefined && g.opacity < 1
        ? [list(atom('opacity'), atom(formatNumber(g.opacity)))]
        : []),
      uuid,
      list(atom('data'), str(g.data)),
    );
  }
  if (g.kind !== 'table') return list(atom(g.kind), uuid);
  return list(
    atom('table'),
    list(atom('column_count'), atom(g.columnWidths.length)),
    list(atom('at'), atom(formatNumber(g.x)), atom(formatNumber(g.y))),
    strokeNode(g.stroke),
    list(atom('column_widths'), ...g.columnWidths.map((w) => atom(formatNumber(w)))),
    list(atom('row_heights'), ...g.rowHeights.map((h) => atom(formatNumber(h)))),
    list(
      atom('cells'),
      ...g.cells.map((cell) =>
        list(
          atom('table_cell'),
          str(cell.text),
          ...(cell.colSpan || cell.rowSpan
            ? [list(atom('span'), atom(cell.colSpan ?? 1), atom(cell.rowSpan ?? 1))]
            : []),
          ...(cell.href ? [list(atom('href'), str(cell.href))] : []),
          effectsNode(cell.style ?? {}),
        ),
      ),
    ),
    uuid,
  );
}

export function pageSetupToSexpr(setup: PageSetup): SList[] {
  const tb = setup.titleBlock;
  const nodes = [
    list(atom('paper'), str(setup.paper), ...(setup.portrait ? [atom('portrait')] : [])),
  ];
  if (tb.title || tb.date || tb.revision || tb.company || tb.comments.some(Boolean)) {
    nodes.push(
      list(
        atom('title_block'),
        ...(tb.title ? [list(atom('title'), str(tb.title))] : []),
        ...(tb.date ? [list(atom('date'), str(tb.date))] : []),
        ...(tb.revision ? [list(atom('rev'), str(tb.revision))] : []),
        ...(tb.company ? [list(atom('company'), str(tb.company))] : []),
        ...tb.comments.flatMap((c, i) => (c ? [list(atom('comment'), atom(i + 1), str(c))] : [])),
      ),
    );
  }
  if (setup.marginsMm !== 10)
    nodes.push(list(atom('dockflow_page_margins'), atom(formatNumber(setup.marginsMm))));
  return nodes;
}
export function parsePageSetup(root: SList): PageSetup {
  const paper = childList(root, 'paper');
  const block = childList(root, 'title_block');
  const field = (h: string) => (block ? (scalarAt(childList(block, h) ?? block, 1) ?? '') : '');
  const comments: string[] = [];
  if (block)
    for (const c of childLists(block, 'comment')) {
      const i = Math.max(0, num(c, 1, comments.length + 1) - 1);
      while (comments.length < i) comments.push('');
      comments[i] = scalarAt(c, 2) ?? '';
    }
  return normalizePageSetup({
    paper: (paper && scalarAt(paper, 1)) || 'A4',
    portrait: paper?.items.some((i) => i.kind === 'atom' && i.value === 'portrait') ?? false,
    marginsMm: num(childList(root, 'dockflow_page_margins'), 1, 10),
    titleBlock: {
      title: field('title'),
      date: field('date'),
      revision: field('rev'),
      company: field('company'),
      comments,
    },
  });
}

// --- Ops --------------------------------------------------------------------
export type GraphicOp =
  | { type: 'add'; graphic: SchematicGraphic }
  | { type: 'update'; uuid: string; patch: Record<string, unknown> }
  | { type: 'delete'; uuid: string }
  | { type: 'move'; uuid: string; dx: number; dy: number }
  | { type: 'tableCell'; uuid: string; index: number; text: string }
  | { type: 'pageSetup'; setup: Partial<PageSetup> };

export function applyGraphicOp(schematic: Schematic, op: GraphicOp): Schematic {
  const next: Schematic = { ...schematic, graphics: [...schematic.graphics] };
  if (op.type === 'add') next.graphics.push(op.graphic);
  else if (op.type === 'delete') next.graphics = next.graphics.filter((g) => g.uuid !== op.uuid);
  else if (op.type === 'update') {
    next.graphics = next.graphics.map((g) =>
      g.uuid === op.uuid
        ? ({ ...g, ...op.patch, uuid: g.uuid, kind: g.kind } as SchematicGraphic)
        : g,
    );
  } else if (op.type === 'move') {
    next.graphics = next.graphics.map((g) => {
      if (g.uuid !== op.uuid) return g;
      if (g.kind === 'polyline' || g.kind === 'bezier')
        return { ...g, points: g.points.map(([x, y]): [number, number] => [x + op.dx, y + op.dy]) };
      if (g.kind === 'arc')
        return {
          ...g,
          start: [g.start[0] + op.dx, g.start[1] + op.dy],
          mid: [g.mid[0] + op.dx, g.mid[1] + op.dy],
          end: [g.end[0] + op.dx, g.end[1] + op.dy],
        };
      if (
        g.kind === 'text' ||
        g.kind === 'text_box' ||
        g.kind === 'rectangle' ||
        g.kind === 'circle' ||
        g.kind === 'image' ||
        g.kind === 'table'
      )
        return { ...g, x: g.x + op.dx, y: g.y + op.dy };
      return g;
    });
  } else if (op.type === 'tableCell') {
    next.graphics = next.graphics.map((g) =>
      g.kind === 'table' && g.uuid === op.uuid
        ? { ...g, cells: g.cells.map((c, i) => (i === op.index ? { ...c, text: op.text } : c)) }
        : g,
    );
  } else if (op.type === 'pageSetup') {
    next.pageSetup = normalizePageSetup({
      ...schematic.pageSetup,
      ...op.setup,
      titleBlock: { ...schematic.pageSetup.titleBlock, ...op.setup.titleBlock },
    });
    next.paper = next.pageSetup.paper;
  }
  return next;
}

export function graphicHyperlinks(
  schematic: Schematic,
): Array<{ uuid: string; href: string; text: string }> {
  const links: Array<{ uuid: string; href: string; text: string }> = [];
  const scan = (uuid: string, text: string, href?: string) => {
    if (href) links.push({ uuid, href, text });
    for (const match of text.matchAll(/https?:\/\/[^\s)"]+/g)) {
      if (match[0] !== href) links.push({ uuid, href: match[0], text });
    }
  };
  for (const g of schematic.graphics) {
    if (g.kind === 'text' || g.kind === 'text_box') scan(g.uuid, g.text, g.href);
    if (g.kind === 'table') for (const cell of g.cells) scan(g.uuid, cell.text, cell.href);
  }
  for (const symbol of schematic.symbols) {
    if (symbol.datasheet && /^https?:\/\//.test(symbol.datasheet)) {
      links.push({ uuid: symbol.uuid, href: symbol.datasheet, text: symbol.reference });
    }
  }
  return links;
}

// --- Plot -------------------------------------------------------------------
export interface PlotSheetOptions {
  format: 'svg' | 'pdf' | 'dxf' | 'hpgl' | 'ps';
  colour?: boolean | undefined;
  scope?: 'sheet' | 'all' | undefined;
  scale?: number | undefined;
  frame?: boolean | undefined;
}
interface Item {
  kind: 'line' | 'rect' | 'circle' | 'text' | 'polyline';
  points: Array<[number, number]>;
  width: number;
  color: string;
  text?: string | undefined;
  size?: number | undefined;
  filled?: boolean | undefined;
}
const esc = (v: string) =>
  v
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const f3 = (v: number) => Number(v.toFixed(3)).toString();

function sheetItems(schematic: Schematic, colour: boolean): Item[] {
  const c = (hex: string) => (colour ? hex : '#000000');
  const items: Item[] = [];
  const frame = drawingSheetFrame(schematic.pageSetup);
  const p = frame.printable;
  items.push({
    kind: 'rect',
    points: [
      [p.x, p.y],
      [p.x + p.width, p.y + p.height],
    ],
    width: 0.25,
    color: c('#840000'),
  });
  for (let i = 1; i < frame.zonesX; i++) {
    const x = p.x + (p.width / frame.zonesX) * i;
    items.push({
      kind: 'line',
      points: [
        [x, p.y],
        [x, p.y + 3],
      ],
      width: 0.15,
      color: c('#840000'),
    });
  }
  frame.zoneLabelsX.forEach((label, i) => {
    items.push({
      kind: 'text',
      points: [[p.x + (p.width / frame.zonesX) * (i + 0.5), p.y + 2.5]],
      width: 0,
      color: c('#840000'),
      text: label,
      size: 2,
    });
  });
  const tb = frame.titleBlock;
  items.push({
    kind: 'rect',
    points: [
      [tb.x, tb.y],
      [tb.x + tb.width, tb.y + tb.height],
    ],
    width: 0.25,
    color: c('#840000'),
  });
  for (const row of tb.rows) {
    items.push({
      kind: 'line',
      points: [
        [row.x, row.y],
        [row.x + row.width, row.y],
      ],
      width: 0.12,
      color: c('#840000'),
    });
    items.push({
      kind: 'text',
      points: [[row.x + 2, row.y + row.height - 1.5]],
      width: 0,
      color: c('#000000'),
      text: `${row.label}: ${row.value}`,
      size: 2.2,
    });
  }
  for (const wire of schematic.wires) {
    items.push({
      kind: 'polyline',
      points: wire.points,
      width: wire.width || 0.15,
      color: c(wire.color ?? '#008000'),
    });
  }
  for (const symbol of schematic.symbols) {
    items.push({
      kind: 'rect',
      points: [
        [symbol.x - 5, symbol.y - 5],
        [symbol.x + 5, symbol.y + 5],
      ],
      width: 0.2,
      color: c('#840000'),
    });
    items.push({
      kind: 'text',
      points: [[symbol.x + 6, symbol.y - 1]],
      width: 0,
      color: c('#0000c8'),
      text: symbol.reference,
      size: 2.5,
    });
    items.push({
      kind: 'text',
      points: [[symbol.x + 6, symbol.y + 2.5]],
      width: 0,
      color: c('#008484'),
      text: symbol.value,
      size: 2.5,
    });
  }
  for (const label of schematic.labels) {
    items.push({
      kind: 'text',
      points: [[label.x, label.y - 0.5]],
      width: 0,
      color: c(label.color ?? '#000000'),
      text: label.text,
      size: label.fontSize ?? 1.27,
    });
  }
  for (const j of schematic.junctions)
    items.push({
      kind: 'circle',
      points: [[j.x, j.y]],
      width: 0.6,
      color: c('#008000'),
      filled: true,
    });
  for (const g of schematic.graphics) {
    const stroke = 'stroke' in g ? g.stroke : undefined;
    const color = c(stroke?.color ?? ('color' in g && g.color ? g.color : '#000000'));
    const width = stroke?.width || 0.15;
    if (g.kind === 'text')
      items.push({
        kind: 'text',
        points: [[g.x, g.y]],
        width: 0,
        color,
        text: g.text,
        size: g.fontSize ?? 1.27,
      });
    else if (g.kind === 'text_box') {
      items.push({
        kind: 'rect',
        points: [
          [g.x, g.y],
          [g.x + g.width, g.y + g.height],
        ],
        width,
        color,
      });
      g.text.split('\n').forEach((line, i) => {
        items.push({
          kind: 'text',
          points: [[g.x + 1, g.y + 3 + i * ((g.fontSize ?? 1.27) * 1.4)]],
          width: 0,
          color,
          text: line,
          size: g.fontSize ?? 1.27,
        });
      });
    } else if (g.kind === 'polyline' || g.kind === 'bezier')
      items.push({ kind: 'polyline', points: g.points, width, color });
    else if (g.kind === 'rectangle')
      items.push({
        kind: 'rect',
        points: [
          [g.x, g.y],
          [g.x + g.width, g.y + g.height],
        ],
        width,
        color,
        filled: g.fill?.type === 'color' || g.fill?.type === 'background',
      });
    else if (g.kind === 'circle')
      items.push({
        kind: 'circle',
        points: [[g.x, g.y]],
        width: g.radius,
        color,
        filled: g.fill?.type === 'color',
      });
    else if (g.kind === 'arc')
      items.push({ kind: 'polyline', points: [g.start, g.mid, g.end], width, color });
    else if (g.kind === 'image')
      items.push({
        kind: 'rect',
        points: [
          [g.x, g.y],
          [
            g.x + Math.max(g.widthPx * g.scale * 0.0254, 10),
            g.y + Math.max(g.heightPx * g.scale * 0.0254, 10),
          ],
        ],
        width: 0.15,
        color,
      });
    else if (g.kind === 'table') {
      const totalW = g.columnWidths.reduce((a, b) => a + b, 0);
      const totalH = g.rowHeights.reduce((a, b) => a + b, 0);
      items.push({
        kind: 'rect',
        points: [
          [g.x, g.y],
          [g.x + totalW, g.y + totalH],
        ],
        width,
        color,
      });
      let cx = g.x;
      for (const w of g.columnWidths.slice(0, -1)) {
        cx += w;
        items.push({
          kind: 'line',
          points: [
            [cx, g.y],
            [cx, g.y + totalH],
          ],
          width,
          color,
        });
      }
      let cy = g.y;
      for (const h of g.rowHeights.slice(0, -1)) {
        cy += h;
        items.push({
          kind: 'line',
          points: [
            [g.x, cy],
            [g.x + totalW, cy],
          ],
          width,
          color,
        });
      }
      const cols = Math.max(g.columnWidths.length, 1);
      g.cells.forEach((cell, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cellX = g.x + g.columnWidths.slice(0, col).reduce((a, b) => a + b, 0);
        const cellY = g.y + g.rowHeights.slice(0, row).reduce((a, b) => a + b, 0);
        items.push({
          kind: 'text',
          points: [[cellX + 1, cellY + (g.rowHeights[row] ?? 5) - 1.5]],
          width: 0,
          color,
          text: cell.text,
          size: cell.style?.fontSize ?? 1.27,
        });
      });
    }
  }
  return items;
}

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
            return `<text x="${f3(item.points[0][0])}" y="${f3(item.points[0][1])}" font-size="${f3(item.size ?? 1.27)}" fill="${item.color}">${esc(item.text ?? '')}</text>`;
          if (item.kind === 'circle')
            return `<circle cx="${f3(item.points[0][0])}" cy="${f3(item.points[0][1])}" r="${f3(item.width)}" fill="${item.filled ? item.color : 'none'}" stroke="${item.color}" stroke-width="0.15"/>`;
          if (item.kind === 'rect')
            return `<rect x="${f3(item.points[0][0])}" y="${f3(item.points[0][1])}" width="${f3(item.points[1][0] - item.points[0][0])}" height="${f3(item.points[1][1] - item.points[0][1])}" fill="${item.filled ? item.color : 'none'}" stroke="${item.color}" stroke-width="${f3(item.width)}"/>`;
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
                item.points[0][0] * scale,
                item.points[0][1] * scale,
                (item.size ?? 1.27) * scale,
                item.text ?? '',
              );
            else if (item.kind === 'circle')
              api.circle(
                item.points[0][0] * scale,
                item.points[0][1] * scale,
                item.width * scale,
                item.filled ?? false,
              );
            else if (item.kind === 'rect')
              api.rect(
                item.points[0][0] * scale,
                item.points[0][1] * scale,
                (item.points[1][0] - item.points[0][0]) * scale,
                (item.points[1][1] - item.points[0][1]) * scale,
                item.filled ?? false,
              );
            else
              for (let i = 1; i < item.points.length; i++)
                api.line(
                  item.points[i - 1][0] * scale,
                  item.points[i - 1][1] * scale,
                  item.points[i][0] * scale,
                  item.points[i][1] * scale,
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
            f3(item.points[0][0] * scale),
            '20',
            f3(-item.points[0][1] * scale),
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
            f3(item.points[0][0] * scale),
            '20',
            f3(-item.points[0][1] * scale),
            '40',
            f3(item.width * scale),
          );
        else {
          const pts =
            item.kind === 'rect'
              ? ([
                  item.points[0],
                  [item.points[1][0], item.points[0][1]],
                  item.points[1],
                  [item.points[0][0], item.points[1][1]],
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
              f3(pts[i - 1][0] * scale),
              '20',
              f3(-pts[i - 1][1] * scale),
              '11',
              f3(pts[i][0] * scale),
              '21',
              f3(-pts[i][1] * scale),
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
            `PU${u(item.points[0][0])},${u(height - item.points[0][1])};LB${(item.text ?? '').replaceAll(';', ',')}\x03`,
          );
        else if (item.kind === 'circle')
          lines.push(
            `PU${u(item.points[0][0])},${u(height - item.points[0][1])};CI${u(item.width)};`,
          );
        else {
          const pts =
            item.kind === 'rect'
              ? ([
                  item.points[0],
                  [item.points[1][0], item.points[0][1]],
                  item.points[1],
                  [item.points[0][0], item.points[1][1]],
                  item.points[0],
                ] as Array<[number, number]>)
              : item.points;
          if (pts.length)
            lines.push(
              `PU${u(pts[0][0])},${u(height - pts[0][1])};PD${pts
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
          `${f3(item.points[0][0] * scale * pt)} ${f3((height - item.points[0][1]) * scale * pt)} moveto (${(item.text ?? '').replaceAll(/[()\\]/g, '')}) show`,
        );
      else if (item.kind === 'circle')
        lines.push(
          'newpath',
          `${f3(item.points[0][0] * scale * pt)} ${f3((height - item.points[0][1]) * scale * pt)} ${f3(item.width * scale * pt)} 0 360 arc`,
          item.filled ? 'fill' : 'stroke',
        );
      else {
        const pts =
          item.kind === 'rect'
            ? ([
                item.points[0],
                [item.points[1][0], item.points[0][1]],
                item.points[1],
                [item.points[0][0], item.points[1][1]],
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
