import { describe, expect, test } from 'bun:test';
import {
  emptySchematic,
  parseSchematic,
  serializeSchematic,
} from '../../../packages/client/src/lib/kicad/schematic';
import {
  applyGraphicOp,
  drawingSheetFrame,
  graphicHyperlinks,
  pageDimensions,
  plotSchematic,
  type SchematicGraphic,
} from '../../../packages/client/src/lib/kicad/schematic-graphics';

const graphics: SchematicGraphic[] = [
  {
    uuid: 'g1',
    kind: 'text',
    text: 'See https://example.com/doc',
    x: 10,
    y: 20,
    fontSize: 2,
    bold: true,
    color: '#ff0000',
    justify: 'center',
    href: 'https://example.com',
  },
  {
    uuid: 'g2',
    kind: 'text_box',
    text: 'Box\nline2',
    x: 30,
    y: 40,
    width: 50,
    height: 20,
    stroke: { width: 0.2, color: '#00ff00' },
    fill: { type: 'color', color: '#0000ff' },
  },
  {
    uuid: 'g3',
    kind: 'polyline',
    points: [
      [0, 0],
      [10, 0],
      [10, 10],
    ],
    stroke: { width: 0.3 },
  },
  { uuid: 'g4', kind: 'rectangle', x: 5, y: 5, width: 20, height: 10 },
  { uuid: 'g5', kind: 'circle', x: 50, y: 50, radius: 7 },
  { uuid: 'g6', kind: 'arc', start: [0, 10], mid: [10, 0], end: [20, 10] },
  {
    uuid: 'g7',
    kind: 'bezier',
    points: [
      [0, 0],
      [5, 10],
      [15, -10],
      [20, 0],
    ],
  },
  {
    uuid: 'g8',
    kind: 'image',
    x: 60,
    y: 60,
    scale: 0.5,
    widthPx: 100,
    heightPx: 50,
    opacity: 0.8,
    data: 'aGVsbG8=',
  },
  {
    uuid: 'g9',
    kind: 'table',
    x: 70,
    y: 70,
    columnWidths: [20, 30],
    rowHeights: [8, 8],
    cells: [
      { text: 'Pin' },
      { text: 'Name', href: 'https://example.org' },
      { text: '1' },
      { text: 'VCC', colSpan: 1 },
    ],
  },
];

function fixture() {
  const schematic = emptySchematic();
  schematic.graphics = graphics;
  schematic.pageSetup = {
    paper: 'A3',
    portrait: true,
    marginsMm: 15,
    titleBlock: {
      title: 'Demo',
      date: '2026-12-27',
      revision: 'B',
      company: 'Dockflow',
      comments: ['note'],
    },
  };
  schematic.paper = 'A3';
  return schematic;
}

describe('schematic graphics slice 32', () => {
  test('all graphic kinds + page setup round-trip', () => {
    const parsed = parseSchematic(serializeSchematic(fixture()));
    expect(parsed.graphics.map((g) => g.kind)).toEqual(graphics.map((g) => g.kind));
    expect(parsed.graphics[0]).toMatchObject({
      text: 'See https://example.com/doc',
      bold: true,
      color: '#ff0000',
      href: 'https://example.com',
    });
    expect(parsed.graphics[7]).toMatchObject({ kind: 'image', scale: 0.5, data: 'aGVsbG8=' });
    const table = parsed.graphics[8]!;
    expect(table.kind).toBe('table');
    if (table.kind === 'table') expect(table.cells[1]!.href).toBe('https://example.org');
    expect(parsed.pageSetup.paper).toBe('A3');
    expect(parsed.pageSetup.portrait).toBe(true);
    expect(parsed.pageSetup.marginsMm).toBe(15);
    expect(parsed.pageSetup.titleBlock).toMatchObject({
      title: 'Demo',
      revision: 'B',
      comments: ['note'],
    });
    expect(parsed.paper).toBe('A3');
  });

  test('ops add/update/move/delete/tableCell/pageSetup', () => {
    let s = fixture();
    s = applyGraphicOp(s, {
      type: 'add',
      graphic: { uuid: 'gx', kind: 'text', text: 'hi', x: 1, y: 2 },
    });
    expect(s.graphics).toHaveLength(10);
    s = applyGraphicOp(s, { type: 'update', uuid: 'gx', patch: { text: 'bye', uuid: 'nope' } });
    expect(s.graphics.at(-1)).toMatchObject({ uuid: 'gx', text: 'bye' });
    s = applyGraphicOp(s, { type: 'move', uuid: 'g3', dx: 5, dy: -5 });
    const line = s.graphics.find((g) => g.uuid === 'g3');
    if (line?.kind === 'polyline') expect(line.points[0]).toEqual([5, -5]);
    s = applyGraphicOp(s, { type: 'tableCell', uuid: 'g9', index: 3, text: 'GND' });
    const table = s.graphics.find((g) => g.uuid === 'g9');
    if (table?.kind === 'table') expect(table.cells[3]!.text).toBe('GND');
    s = applyGraphicOp(s, { type: 'delete', uuid: 'gx' });
    expect(s.graphics).toHaveLength(9);
    s = applyGraphicOp(s, { type: 'pageSetup', setup: { paper: 'Letter', portrait: false } });
    expect(s.paper).toBe('Letter');
    expect(s.pageSetup.titleBlock.title).toBe('Demo');
  });

  test('hyperlinks from href, bare URLs, table cells, datasheets', () => {
    const s = fixture();
    s.symbols.push({
      uuid: 's1',
      libId: 'Device:R',
      reference: 'R1',
      value: '10k',
      footprint: '',
      x: 0,
      y: 0,
      angle: 0,
      datasheet: 'https://example.net/r.pdf',
    });
    const links = graphicHyperlinks(s);
    expect(links.map((l) => l.href)).toContain('https://example.com');
    expect(links.map((l) => l.href)).toContain('https://example.com/doc');
    expect(links.map((l) => l.href)).toContain('https://example.org');
    expect(links.map((l) => l.href)).toContain('https://example.net/r.pdf');
  });

  test('page dimensions, frame zones and title block', () => {
    const dims = pageDimensions(fixture().pageSetup);
    expect(dims.width).toBe(297);
    expect(dims.height).toBe(420);
    expect(dims.printable.width).toBe(267);
    const frame = drawingSheetFrame(fixture().pageSetup);
    expect(frame.zonesX).toBeGreaterThan(1);
    expect(frame.titleBlock.rows.map((r) => r.label)).toContain('Title');
    expect(frame.titleBlock.rows.find((r) => r.label === 'Rev')?.value).toBe('B');
  });

  test('plot formats colour/BW and all sheets', () => {
    const s = fixture();
    s.subsheets = { 'sub.kicad_sch': emptySchematic() };
    const expectedContentLengths = {
      svg: 3238,
      pdf: 2750,
      dxf: 2930,
      hpgl: 1238,
      ps: 3090,
    } as const;
    for (const format of ['svg', 'pdf', 'dxf', 'hpgl', 'ps'] as const) {
      const files = plotSchematic(s, { format, scope: 'all' });
      expect(files).toHaveLength(2);
      expect(files[0]!.filename.endsWith(`.${format}`)).toBe(true);
      expect(files[0]!.content.length).toBe(expectedContentLengths[format]);
    }
    const colour = plotSchematic(s, { format: 'svg', colour: true })[0]!.content;
    const bw = plotSchematic(s, { format: 'svg', colour: false })[0]!.content;
    expect(colour).toContain('#ff0000');
    expect(bw.match(/#[0-9a-f]{6}/gi)?.filter((c) => c.toLowerCase() === '#ff0000')).toEqual([]);
    expect(plotSchematic(s, { format: 'pdf' })[0]!.content.startsWith('%PDF')).toBe(true);
    expect(plotSchematic(s, { format: 'dxf' })[0]!.content).toContain('ENTITIES');
    expect(plotSchematic(s, { format: 'hpgl' })[0]!.content).toContain('IN;');
    expect(plotSchematic(s, { format: 'ps' })[0]!.content).toContain('%!PS');
  });
});
