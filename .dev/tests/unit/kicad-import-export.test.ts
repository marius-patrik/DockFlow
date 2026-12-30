import { describe, expect, test } from 'bun:test';
import { applyNetlistToBoard } from '../../../packages/client/src/lib/kicad/apply-netlist-to-board';
import {
  emptyBoard,
  instantiateFootprint,
  netIdFor,
} from '../../../packages/client/src/lib/kicad/board';
import { detectForeignFormat } from '../../../packages/client/src/lib/kicad/detect-foreign-format';
import { exportBoardDxf } from '../../../packages/client/src/lib/kicad/export-board-dxf';
import { exportBoardSvg } from '../../../packages/client/src/lib/kicad/export-board-svg';
import { exportIdf } from '../../../packages/client/src/lib/kicad/export-idf';
import { exportNetlist } from '../../../packages/client/src/lib/kicad/export-netlist';
import { exportSchematicSvg } from '../../../packages/client/src/lib/kicad/export-schematic-svg';
import { exportStep } from '../../../packages/client/src/lib/kicad/export-step';
import { importAltiumProject } from '../../../packages/client/src/lib/kicad/import-altium-project';
import { importDxf } from '../../../packages/client/src/lib/kicad/import-dxf';
import { importEasyEda } from '../../../packages/client/src/lib/kicad/import-easy-eda';
import {
  importEagleBoard,
  importEagleLibrary,
  importEagleSchematic,
  parseEagleRot,
} from '../../../packages/client/src/lib/kicad/import-export';
import { importGedaSchematic } from '../../../packages/client/src/lib/kicad/import-geda-schematic';
import { importIdf } from '../../../packages/client/src/lib/kicad/import-idf';
import { importImageGraphic } from '../../../packages/client/src/lib/kicad/import-image-graphic';
import { importPadsBoard } from '../../../packages/client/src/lib/kicad/import-pads-board';
import { importStepOutline } from '../../../packages/client/src/lib/kicad/import-step-outline';
import { parseNetlist } from '../../../packages/client/src/lib/kicad/parse-netlist';
import { reportText } from '../../../packages/client/src/lib/kicad/report-text';
import { compileNets, emptySchematic } from '../../../packages/client/src/lib/kicad/schematic';

const EAGLE_SCH = `<?xml version="1.0" encoding="utf-8"?>
<eagle version="9.6.2"><drawing><schematic>
<libraries><library name="rcl">
<symbols><symbol name="R">
<wire x1="-1.016" y1="2.54" x2="1.016" y2="2.54" width="0.254" layer="94"/>
<rectangle x1="-1.016" y1="2.54" x2="1.016" y2="-2.54" layer="94"/>
<pin name="1" x="0" y="3.81" length="short" direction="pas" rot="R90"/>
<pin name="2" x="0" y="-3.81" length="short" direction="pas" rot="R270"/>
</symbol></symbols>
<packages><package name="0603">
<smd name="1" x="-0.8" y="0" dx="0.8" dy="0.8" layer="1"/>
<smd name="2" x="0.8" y="0" dx="0.8" dy="0.8" layer="1"/>
<wire x1="-1.2" y1="0.6" x2="1.2" y2="0.6" width="0.15" layer="21"/>
</package></packages>
<devicesets><deviceset name="R" prefix="R">
<gates><gate name="G$1" symbol="R" x="0" y="0"/></gates>
<devices><device name="" package="0603"><connects>
<connect gate="G$1" pin="1" pad="1"/><connect gate="G$1" pin="2" pad="2"/>
</connects></device></devices>
</deviceset></devicesets>
</library></libraries>
<parts>
<part name="R1" library="rcl" deviceset="R" device="" value="10k"/>
<part name="R2" library="rcl" deviceset="R" device="" value="10k"/>
</parts>
<sheets><sheet>
<instances>
<instance part="R1" gate="G$1" x="25.4" y="50.8" rot="R0"/>
<instance part="R2" gate="G$1" x="38.1" y="50.8" rot="R0"/>
</instances>
<nets><net name="MID"><segment>
<wire x1="25.4" y1="46.99" x2="38.1" y2="46.99" width="0.1524" layer="91"/>
<pinref part="R1" gate="G$1" pin="2"/><pinref part="R2" gate="G$1" pin="2"/>
<label x="31.75" y="46.99" size="1.778" layer="95"/>
</segment></net></nets>
</sheet></sheets>
</schematic></drawing></eagle>`;

const EAGLE_BRD = `<?xml version="1.0"?>
<eagle version="9.6.2"><drawing><board>
<libraries><library name="rcl">
<packages><package name="0603">
<smd name="1" x="-0.8" y="0" dx="0.8" dy="0.8" layer="1"/>
<smd name="2" x="0.8" y="0" dx="0.8" dy="0.8" layer="1"/>
</package></packages>
</library></libraries>
<plain>
<wire x1="0" y1="0" x2="50" y2="0" width="0.1" layer="20"/>
<wire x1="50" y1="0" x2="50" y2="30" width="0.1" layer="20"/>
<wire x1="50" y1="30" x2="0" y2="30" width="0.1" layer="20"/>
<wire x1="0" y1="30" x2="0" y2="0" width="0.1" layer="20"/>
</plain>
<elements>
<element name="R1" library="rcl" package="0603" value="10k" x="10" y="-15" rot="R0"/>
<element name="R2" library="rcl" package="0603" value="10k" x="20" y="-15" rot="MR90"/>
</elements>
<signals><signal name="MID">
<contactref element="R1" pad="2"/><contactref element="R2" pad="1"/>
<wire x1="10.8" y1="-15" x2="20" y2="-15.8" width="0.25" layer="1"/>
<via x="15" y="-20" drill="0.3" diameter="0.6"/>
</signal></signals>
</board></drawing></eagle>`;

function fixtureBoard() {
  const board = emptyBoard();
  const r1 = instantiateFootprint('Resistor_SMD:R_0603_1608Metric', 'R1', '10k', 20, 20);
  const net = netIdFor(board, 'NET1');
  const pad = r1.pads[0];
  if (pad) pad.netId = net;
  board.footprints = [r1];
  board.tracks = [
    { uuid: 't1', start: [19.2, 20], end: [30, 20], width: 0.25, layer: 'F.Cu', netId: net },
  ];
  board.graphics = [
    { uuid: 'g1', kind: 'rect', layer: 'Edge.Cuts', start: [10, 10], end: [40, 35], width: 0.1 },
  ];
  return board;
}

describe('eagle import', () => {
  test('rot parsing', () => {
    expect(parseEagleRot('MR90')).toEqual({ angle: 90, mirror: true });
    expect(parseEagleRot('R270')).toEqual({ angle: 270, mirror: false });
    expect(parseEagleRot(undefined)).toEqual({ angle: 0, mirror: false });
  });
  test('schematic: symbols, wires, labels, connectivity', () => {
    const { schematic, report } = importEagleSchematic(EAGLE_SCH);
    expect(schematic.symbols).toHaveLength(2);
    expect(schematic.symbols[0]).toMatchObject({
      reference: 'R1',
      value: '10k',
      footprint: 'rcl:0603',
      x: 25.4,
      y: -50.8,
    });
    expect(schematic.embeddedSymbols[0]?.pins).toHaveLength(2);
    expect(schematic.labels[0]?.text).toBe('MID');
    const nets = compileNets(schematic);
    const mid = nets.find((net) => net.pins.length === 2);
    expect(mid?.pins.map((pin) => pin.reference).sort()).toEqual(['R1', 'R2']);
    expect(reportText(report)).toContain('Mapped:');
  });
  test('board: footprints, outline, tracks, vias, nets, mirror side', () => {
    const { board } = importEagleBoard(EAGLE_BRD);
    expect(board.footprints).toHaveLength(2);
    expect(board.footprints[1]?.layer).toBe('B.Cu');
    expect(board.graphics.filter((g) => g.layer === 'Edge.Cuts')).toHaveLength(4);
    expect(board.tracks).toHaveLength(1);
    expect(board.vias[0]).toMatchObject({ x: 15, y: 20, drill: 0.3 });
    const mid = board.nets.find((net) => net.name === 'MID');
    expect(board.footprints[0]?.pads[1]?.netId ?? -1).toBe(mid?.id ?? -2);
  });
  test('library import', () => {
    const libraryXml = EAGLE_SCH.slice(
      EAGLE_SCH.indexOf('<library name="rcl">'),
      EAGLE_SCH.indexOf('</libraries>'),
    );
    const { symbols, footprints } = importEagleLibrary(
      `<eagle><drawing>${libraryXml}</drawing></eagle>`,
    );
    expect(symbols.length).toBeGreaterThan(0);
    expect(footprints[0]?.pads).toHaveLength(2);
  });
});

describe('other foreign formats', () => {
  test('easyeda pcb + schematic', () => {
    const pcb = importEasyEda(
      JSON.stringify({ docType: '3', shape: ['TRACK~1~1~NET1~0 0 100 0', 'VIA~50~50~2~1~NET1'] }),
    );
    expect(pcb.board?.tracks[0]?.end[0] ?? 0).toBeCloseTo(25.4);
    expect(pcb.board?.vias).toHaveLength(1);
    const sch = importEasyEda(
      JSON.stringify({ docType: '1', shape: ['W~0 0 100 0', 'N~50~0~0~VCC', 'J~50~0'] }),
    );
    expect(sch.schematic?.labels[0]?.text).toBe('VCC');
    expect(sch.schematic?.junctions).toHaveLength(1);
  });
  test('geda schematic', () => {
    const { schematic } = importGedaSchematic(
      'v 20220529 2\nC 1000 2000 1 0 0 resistor-1.sym\n{\nT 1000 2100 5 10 1 1 0 0 1\nrefdes=R1\nT 1000 1900 5 10 1 1 0 0 1\nvalue=10k\n}\nN 1000 2200 1000 3000 4\n',
    );
    expect(schematic.symbols[0]).toMatchObject({ reference: 'R1', value: '10k' });
    expect(schematic.wires).toHaveLength(1);
  });
  test('pads board + altium project + detection', () => {
    const { board } = importPadsBoard(
      '*PADS-PCB*\n*PART*\nR1 0603\nR2 0603\n*NET*\n*SIGNAL* MID\nR1.2 R2.1\n*END*\n',
    );
    expect(board.footprints).toHaveLength(2);
    expect(board.footprints[0]?.pads[0]?.netId ?? 0).toBeGreaterThan(0);
    const project = importAltiumProject(
      '[Document1]\nDocumentPath=Main.SchDoc\n[Document2]\nDocumentPath=Board.PcbDoc\n',
    );
    expect(project.documents.map((d) => d.kind)).toEqual(['schematic', 'board']);
    expect(detectForeignFormat('x.brd', '\x00\x01binary').importable).toBe(false);
    expect(detectForeignFormat('x.sch', '<eagle>').format).toBe('Eagle schematic');
  });
});

describe('netlist import', () => {
  test('round-trip all four dialects through export', () => {
    const { schematic } = importEagleSchematic(EAGLE_SCH);
    for (const format of ['kicad', 'cadstar', 'orcadpcb2', 'pads'] as const) {
      const text = exportNetlist(schematic, format);
      const parsed = parseNetlist(text, format);
      expect(parsed.components.map((c) => c.reference).sort()).toEqual(['R1', 'R2']);
      expect(parsed.nets.some((net) => net.pins.length === 2)).toBe(true);
    }
  });
  test('apply to board assigns pad nets', () => {
    const parsed = parseNetlist(
      '*PADS-PCB*\n*PART*\nR1 0603\n*NET*\n*SIGNAL* VCC\nR1.1\n*END*\n',
      'pads',
    );
    const { board } = applyNetlistToBoard(emptyBoard(), parsed);
    const vcc = board.nets.find((net) => net.name === 'VCC');
    expect(board.footprints[0]?.pads[0]?.netId ?? -1).toBe(vcc?.id ?? -2);
  });
});

describe('interchange', () => {
  test('dxf import units/layers/entities + export header', () => {
    const dxf = [
      '0',
      'SECTION',
      '2',
      'HEADER',
      '9',
      '$INSUNITS',
      '70',
      '1',
      '0',
      'ENDSEC',
      '0',
      'SECTION',
      '2',
      'ENTITIES',
      '0',
      'LINE',
      '8',
      'OUTLINE',
      '10',
      '0',
      '20',
      '0',
      '11',
      '2',
      '21',
      '0',
      '0',
      'CIRCLE',
      '8',
      'SILK',
      '10',
      '1',
      '20',
      '1',
      '40',
      '0.5',
      '0',
      'LWPOLYLINE',
      '8',
      '0',
      '70',
      '1',
      '10',
      '0',
      '20',
      '0',
      '10',
      '1',
      '20',
      '0',
      '10',
      '1',
      '20',
      '1',
      '0',
      'TEXT',
      '8',
      'SILK',
      '10',
      '0.5',
      '20',
      '0.5',
      '40',
      '0.1',
      '1',
      'REV A',
      '0',
      'ENDSEC',
      '0',
      'EOF',
      '',
    ].join('\n');
    const { board, report } = importDxf(dxf);
    const outline = board.graphics.find((g) => g.layer === 'Edge.Cuts');
    expect(outline?.end[0]).toBeCloseTo(50.8); // 2 inch → mm
    expect(board.graphics.some((g) => g.kind === 'circle')).toBe(true);
    expect(board.graphics.some((g) => g.text === 'REV A')).toBe(true);
    expect(report.mapped.join(' ')).toContain('25.4');
    const exported = exportBoardDxf(fixtureBoard(), { units: 'inch', layers: ['Edge.Cuts'] });
    expect(exported[0]?.content).toContain('$INSUNITS');
    expect(exported[0]?.content).toContain('ENTITIES');
  });
  test('step export + outline import round-trip', () => {
    const step = exportStep(fixtureBoard(), 'divider');
    expect(step.content).toContain('ISO-10303-21');
    expect(step.content).toContain('FACETED_BREP');
    expect(step.content).toContain('AUTOMOTIVE_DESIGN');
    const { board } = importStepOutline(step.content);
    expect(board.graphics.filter((g) => g.layer === 'Edge.Cuts').length).toBe(8);
    expect(board.thickness).toBeGreaterThan(0);
  });
  test('idf export + import round-trip', () => {
    const files = exportIdf(fixtureBoard(), 'divider');
    expect(files.map((f) => f.filename)).toEqual(['divider.emn', 'divider.emp']);
    const { board } = importIdf(files[0]?.content ?? '');
    expect(board.footprints[0]?.reference).toBe('R1');
    expect(board.graphics.filter((g) => g.layer === 'Edge.Cuts').length).toBe(3);
    expect(board.thickness).toBeCloseTo(1.6);
  });
  test('svg documentation export', () => {
    const { schematic } = importEagleSchematic(EAGLE_SCH);
    expect(exportSchematicSvg(schematic).content).toContain('>R1<');
    const boardSvg = exportBoardSvg(fixtureBoard());
    expect(boardSvg.content).toContain('>R1<');
    expect(boardSvg.filename).toBe('board.svg');
    expect(emptySchematic().symbols).toHaveLength(0);
  });
  test('image import png/jpeg/gif scaling', () => {
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47], 0);
    png.set([0, 0, 0x04, 0xb0], 16); // 1200
    png.set([0, 0, 0x03, 0x20], 20); // 800
    const imported = importImageGraphic(png, { widthMm: 60 });
    expect(imported).toMatchObject({ format: 'png', widthPx: 1200, heightPx: 800 });
    expect(imported.heightMm).toBeCloseTo(40);
    const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x40, 0x01, 0xc8, 0x00]);
    expect(importImageGraphic(gif).widthPx).toBe(320);
    expect(() => importImageGraphic(new Uint8Array([1, 2, 3]))).toThrow();
  });
});
