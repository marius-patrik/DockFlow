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
} from '../sexpr';

/** KiCad's default schematic text size (mm; 50 mil). */
export const SCHEMATIC_TEXT_FONT_SIZE_MM = 1.27;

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
  const [w, h] = PAPER_SIZES_MM[setup.paper] ?? PAPER_SIZES_MM.A4 ?? [0, 0];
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
export const num = (node: SList | undefined, index: number, fallback = 0) => {
  const value = Number(node && scalarAt(node, index));
  return Number.isFinite(value) ? value : fallback;
};
export function colorHex(node: SList | undefined): string | undefined {
  if (!node) return undefined;
  const a = num(node, 4);
  if (!a) return undefined;
  const hex = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${hex(num(node, 1))}${hex(num(node, 2))}${hex(num(node, 3))}`;
}
export function colorNode(hex: string): SList {
  const v = Number.parseInt(hex.replace('#', ''), 16) || 0;
  return list(atom('color'), atom((v >> 16) & 255), atom((v >> 8) & 255), atom(v & 255), atom(1));
}
export function parseEffects(node: SList): GraphicTextStyle {
  const effects = childList(node, 'effects');
  const font = effects ? childList(effects, 'font') : undefined;
  const size = font ? childList(font, 'size') : undefined;
  const justify = effects ? scalarAt(childList(effects, 'justify') ?? effects, 1) : null;
  const color = colorHex(font ? childList(font, 'color') : undefined);
  return {
    ...(size ? { fontSize: num(size, 1, SCHEMATIC_TEXT_FONT_SIZE_MM) } : {}),
    ...(font && childList(font, 'bold') ? { bold: true } : {}),
    ...(font && childList(font, 'italic') ? { italic: true } : {}),
    ...(color ? { color } : {}),
    ...(justify === 'left' || justify === 'center' || justify === 'right' ? { justify } : {}),
  };
}
export function effectsNode(style: GraphicTextStyle): SList {
  const size = style.fontSize ?? SCHEMATIC_TEXT_FONT_SIZE_MM;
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
export function parseStroke(node: SList): GraphicStroke | undefined {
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
export function strokeNode(stroke?: GraphicStroke): SList {
  return list(
    atom('stroke'),
    list(atom('width'), atom(formatNumber(stroke?.width ?? 0))),
    list(atom('type'), atom(stroke?.type ?? 'default')),
    ...(stroke?.color ? [colorNode(stroke.color)] : []),
  );
}
export function parseFill(node: SList): GraphicFill | undefined {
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
export function fillNode(fill?: GraphicFill): SList {
  return list(
    atom('fill'),
    list(atom('type'), atom(fill?.type ?? 'none')),
    ...(fill?.color ? [colorNode(fill.color)] : []),
  );
}
export const uuidOf = (node: SList, fallback: string) =>
  scalarAt(childList(node, 'uuid') ?? node, 1) ?? fallback;
export const atOf = (node: SList): [number, number, number] => {
  const at = childList(node, 'at');
  return [num(at, 1), num(at, 2), num(at, 3)];
};
export const ptsOf = (node: SList): Array<[number, number]> =>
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

export const xy = ([x, y]: [number, number]) =>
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
