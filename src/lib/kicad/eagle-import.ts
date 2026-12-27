/**
 * Eagle XML import (slice 16, §10): `.sch` schematic, `.brd` board and
 * `.lbr` library. Eagle coordinates are millimetres Y-up; schematic and
 * board models are Y-down, so Y flips and rotation negates (mirrored
 * board elements land on B.Cu).
 */
import { type Board, emptyBoard, type FootprintInstance, netIdFor, type Pad } from './board';
import type { FootprintDef } from './footprint-file';
import { type ConversionReport, newReport } from './import-export';
import { emptySchematic, newUuid, type PlacedSymbol, type Schematic } from './schematic';
import type { PinElectricalType, SymbolDef, SymbolGraphic } from './symbol-library';

/* ------------------------------------------------------------------ */
/* Minimal XML reader (Eagle files are machine-generated XML)          */
/* ------------------------------------------------------------------ */
interface XmlNode {
  tag: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}
const decodeEntities = (value: string) =>
  value
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replaceAll('&amp;', '&');

export function parseXml(text: string): XmlNode {
  const root: XmlNode = { tag: '#root', attrs: {}, children: [], text: '' };
  const stack = [root];
  const token =
    /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<![^>]*>|<\/\s*([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let match: RegExpExecArray | null;
  // biome-ignore lint/suspicious/noAssignInExpressions: tokenizer loop
  while ((match = token.exec(text)) !== null) {
    const [, cdata, closeTag, openTag, attrText, selfClose, textRun] = match;
    const parent = stack[stack.length - 1] as XmlNode;
    if (cdata !== undefined) parent.text += cdata;
    else if (closeTag) {
      if (stack.length > 1) stack.pop();
    } else if (openTag) {
      const attrs: Record<string, string> = {};
      for (const attr of (attrText ?? '').matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
        attrs[attr[1] as string] = decodeEntities(attr[2] ?? attr[3] ?? '');
      }
      const node: XmlNode = { tag: openTag, attrs, children: [], text: '' };
      parent.children.push(node);
      if (!selfClose) stack.push(node);
    } else if (textRun !== undefined) parent.text += decodeEntities(textRun);
  }
  const first = root.children[0];
  if (!first) throw new Error('No XML root element found');
  return first;
}
const kids = (node: XmlNode | undefined, tag: string): XmlNode[] =>
  node?.children.filter((child) => child.tag === tag) ?? [];
const kid = (node: XmlNode | undefined, tag: string): XmlNode | undefined =>
  node?.children.find((child) => child.tag === tag);
const num = (node: XmlNode, attr: string, fallback = 0): number => {
  const value = Number(node.attrs[attr]);
  return Number.isFinite(value) ? value : fallback;
};
/** Eagle rotation string (`R90`, `MR180`, `S R45`) → angle + mirror flag. */
export function parseEagleRot(rot: string | undefined): { angle: number; mirror: boolean } {
  const value = (rot ?? '').toUpperCase();
  const angle = Number(value.match(/R(-?[\d.]+)/)?.[1] ?? 0);
  return { angle: Number.isFinite(angle) ? angle : 0, mirror: value.includes('M') };
}

const EAGLE_PIN_LENGTH: Record<string, number> = {
  point: 0,
  short: 2.54,
  middle: 5.08,
  long: 7.62,
};
const EAGLE_PIN_TYPE: Record<string, PinElectricalType> = {
  in: 'input',
  out: 'output',
  io: 'bidirectional',
  oc: 'open_collector',
  hiz: 'tri_state',
  pas: 'passive',
  pwr: 'power_in',
  sup: 'power_out',
  nc: 'no_connect',
};

function eagleSymbolDef(library: string, symbol: XmlNode, report: ConversionReport): SymbolDef {
  const graphics: SymbolGraphic[] = [];
  for (const wire of kids(symbol, 'wire')) {
    graphics.push({
      type: 'line',
      points: [
        [num(wire, 'x1'), num(wire, 'y1')],
        [num(wire, 'x2'), num(wire, 'y2')],
      ],
    });
    if (num(wire, 'curve')) report.approximated.push(`curved wire in ${symbol.attrs.name} → line`);
  }
  for (const rect of kids(symbol, 'rectangle')) {
    graphics.push({
      type: 'rectangle',
      x1: num(rect, 'x1'),
      y1: num(rect, 'y1'),
      x2: num(rect, 'x2'),
      y2: num(rect, 'y2'),
    });
  }
  for (const circle of kids(symbol, 'circle')) {
    graphics.push({
      type: 'circle',
      x: num(circle, 'x'),
      y: num(circle, 'y'),
      radius: num(circle, 'radius'),
    });
  }
  for (const text of kids(symbol, 'text')) {
    if (text.text.trim().startsWith('>')) continue; // >NAME/>VALUE placeholders
    graphics.push({
      type: 'text',
      x: num(text, 'x'),
      y: num(text, 'y'),
      text: text.text.trim(),
      size: num(text, 'size', 1.778),
    });
  }
  const pins = kids(symbol, 'pin').map((pin) => {
    const { angle } = parseEagleRot(pin.attrs.rot);
    return {
      number: pin.attrs.name ?? '',
      name: pin.attrs.name ?? '',
      x: num(pin, 'x'),
      y: num(pin, 'y'),
      angle,
      length: EAGLE_PIN_LENGTH[pin.attrs.length ?? 'middle'] ?? 5.08,
      electricalType: EAGLE_PIN_TYPE[pin.attrs.direction ?? 'pas'] ?? 'passive',
    };
  });
  return {
    libId: `${library}:${symbol.attrs.name ?? 'SYM'}`,
    name: symbol.attrs.name ?? 'SYM',
    referencePrefix: 'U',
    description: kid(symbol, 'description')?.text.trim() ?? '',
    keywords: '',
    footprint: '',
    pins,
    graphics,
  };
}

function eagleFootprintDef(library: string, pkg: XmlNode, report: ConversionReport): FootprintDef {
  const pads: FootprintDef['pads'] = [];
  for (const smd of kids(pkg, 'smd')) {
    const layer = num(smd, 'layer', 1);
    const { angle } = parseEagleRot(smd.attrs.rot);
    pads.push({
      number: smd.attrs.name ?? '',
      type: 'smd',
      shape: 'rect',
      x: num(smd, 'x'),
      y: -num(smd, 'y'),
      angle: -angle,
      width: num(smd, 'dx', 1),
      height: num(smd, 'dy', 1),
      layers: layer === 16 ? ['B.Cu', 'B.Paste', 'B.Mask'] : ['F.Cu', 'F.Paste', 'F.Mask'],
    });
  }
  for (const pad of kids(pkg, 'pad')) {
    const drill = num(pad, 'drill', 0.8);
    const diameter = num(pad, 'diameter') || drill + 0.6;
    pads.push({
      number: pad.attrs.name ?? '',
      type: 'thru_hole',
      shape: pad.attrs.shape === 'square' ? 'rect' : 'circle',
      x: num(pad, 'x'),
      y: -num(pad, 'y'),
      angle: 0,
      width: diameter,
      height: diameter,
      drill,
      layers: ['*.Cu', '*.Mask'],
    });
  }
  const graphics: FootprintDef['graphics'] = [];
  for (const wire of kids(pkg, 'wire')) {
    const layer = num(wire, 'layer');
    const mapped =
      layer === 21 ? 'F.SilkS' : layer === 22 ? 'B.SilkS' : layer === 51 ? 'F.Fab' : null;
    if (!mapped) {
      report.dropped.push(`package wire on Eagle layer ${layer} (${pkg.attrs.name})`);
      continue;
    }
    graphics.push({
      kind: 'fp_line',
      layer: mapped,
      width: num(wire, 'width', 0.15),
      start: [num(wire, 'x1'), -num(wire, 'y1')],
      end: [num(wire, 'x2'), -num(wire, 'y2')],
    });
  }
  const xs = pads.map((pad) => Math.abs(pad.x) + pad.width / 2);
  const ys = pads.map((pad) => Math.abs(pad.y) + pad.height / 2);
  return {
    name: `${library}:${pkg.attrs.name ?? 'PKG'}`,
    layer: 'F.Cu',
    description: kid(pkg, 'description')?.text.trim() ?? '',
    tags: '',
    attributes: [pads.some((pad) => pad.type === 'smd') ? 'smd' : 'through_hole'],
    pads,
    graphics,
    models: [],
    courtyard: {
      width: Math.max(2, 2 * Math.max(0, ...xs) + 0.5),
      height: Math.max(2, 2 * Math.max(0, ...ys) + 0.5),
    },
    preserved: [],
  };
}

interface EagleLibrary {
  symbols: Map<string, SymbolDef>;
  footprints: Map<string, FootprintDef>;
  /** deviceset name → gate name → symbol libId, and device → package + connects */
  devicesets: Map<
    string,
    {
      prefix: string;
      gates: Map<string, { symbol: string; x: number; y: number }>;
      devices: Map<
        string,
        { packageName: string; connects: Array<{ gate: string; pin: string; pad: string }> }
      >;
    }
  >;
}
function parseEagleLibraries(
  librariesNode: XmlNode | undefined,
  report: ConversionReport,
): Map<string, EagleLibrary> {
  const libraries = new Map<string, EagleLibrary>();
  for (const libraryNode of kids(librariesNode, 'library')) {
    const name = libraryNode.attrs.name ?? 'eagle';
    const library: EagleLibrary = {
      symbols: new Map(),
      footprints: new Map(),
      devicesets: new Map(),
    };
    for (const symbol of kids(kid(libraryNode, 'symbols'), 'symbol')) {
      const def = eagleSymbolDef(name, symbol, report);
      library.symbols.set(def.name, def);
    }
    for (const pkg of kids(kid(libraryNode, 'packages'), 'package')) {
      const def = eagleFootprintDef(name, pkg, report);
      library.footprints.set(pkg.attrs.name ?? '', def);
    }
    for (const deviceset of kids(kid(libraryNode, 'devicesets'), 'deviceset')) {
      const gates = new Map<string, { symbol: string; x: number; y: number }>();
      for (const gate of kids(kid(deviceset, 'gates'), 'gate')) {
        gates.set(gate.attrs.name ?? '', {
          symbol: gate.attrs.symbol ?? '',
          x: num(gate, 'x'),
          y: num(gate, 'y'),
        });
      }
      const devices = new Map<
        string,
        { packageName: string; connects: Array<{ gate: string; pin: string; pad: string }> }
      >();
      for (const device of kids(kid(deviceset, 'devices'), 'device')) {
        devices.set(device.attrs.name ?? '', {
          packageName: device.attrs.package ?? '',
          connects: kids(kid(device, 'connects'), 'connect').map((connect) => ({
            gate: connect.attrs.gate ?? '',
            pin: connect.attrs.pin ?? '',
            pad: connect.attrs.pad ?? '',
          })),
        });
      }
      library.devicesets.set(deviceset.attrs.name ?? '', {
        prefix: deviceset.attrs.prefix ?? 'U',
        gates,
        devices,
      });
    }
    libraries.set(name, library);
  }
  return libraries;
}

/** Eagle `.lbr` library → symbol + footprint definitions. */
export function importEagleLibrary(text: string): {
  symbols: SymbolDef[];
  footprints: FootprintDef[];
  report: ConversionReport;
} {
  const report = newReport('Eagle library (.lbr)');
  const root = parseXml(text);
  const drawing = kid(root, 'drawing') ?? root;
  const libraryNode = kid(drawing, 'library');
  if (!libraryNode) throw new Error('Not an Eagle library (no <library> element)');
  // .lbr has the library directly under drawing; reuse the container parser.
  const container: XmlNode = {
    tag: 'libraries',
    attrs: {},
    text: '',
    children: [{ ...libraryNode, attrs: { name: libraryNode.attrs.name ?? 'eagle' } }],
  };
  const libraries = parseEagleLibraries(container, report);
  const symbols = [...libraries.values()].flatMap((library) => [...library.symbols.values()]);
  const footprints = [...libraries.values()].flatMap((library) => [...library.footprints.values()]);
  report.mapped.push(`${symbols.length} symbols`, `${footprints.length} footprints`);
  return { symbols, footprints, report };
}

/** Eagle `.sch` schematic (XML) → Dockflow schematic with embedded symbols. */
export function importEagleSchematic(text: string): {
  schematic: Schematic;
  report: ConversionReport;
} {
  const report = newReport('Eagle schematic (.sch)');
  const root = parseXml(text);
  const schematicNode = kid(kid(root, 'drawing') ?? root, 'schematic');
  if (!schematicNode) throw new Error('Not an Eagle schematic (no <schematic> element)');
  const libraries = parseEagleLibraries(kid(schematicNode, 'libraries'), report);
  const schematic = emptySchematic();
  const parts = new Map<string, XmlNode>();
  for (const part of kids(kid(schematicNode, 'parts'), 'part')) {
    parts.set(part.attrs.name ?? '', part);
  }
  const usedSymbols = new Map<string, SymbolDef>();
  let sheetIndex = 0;
  for (const sheet of kids(kid(schematicNode, 'sheets'), 'sheet')) {
    sheetIndex += 1;
    if (sheetIndex > 1) {
      report.approximated.push(`sheet ${sheetIndex} flattened onto sheet 1`);
    }
    for (const instance of kids(kid(sheet, 'instances'), 'instance')) {
      const part = parts.get(instance.attrs.part ?? '');
      if (!part) {
        report.dropped.push(`instance of unknown part ${instance.attrs.part}`);
        continue;
      }
      const library = libraries.get(part.attrs.library ?? '');
      const deviceset = library?.devicesets.get(part.attrs.deviceset ?? '');
      const gate = deviceset?.gates.get(instance.attrs.gate ?? '');
      const device = deviceset?.devices.get(part.attrs.device ?? '');
      const symbolDef = gate ? library?.symbols.get(gate.symbol) : undefined;
      if (!symbolDef || !library) {
        report.dropped.push(
          `${part.attrs.name}: symbol ${gate?.symbol ?? '?'} not in embedded libraries`,
        );
        continue;
      }
      const def: SymbolDef = {
        ...symbolDef,
        referencePrefix: deviceset?.prefix ?? symbolDef.referencePrefix,
        footprint: device?.packageName
          ? `${part.attrs.library}:${device.packageName}`
          : symbolDef.footprint,
      };
      usedSymbols.set(def.libId, def);
      const { angle, mirror } = parseEagleRot(instance.attrs.rot);
      if (mirror) report.approximated.push(`${part.attrs.name}: mirrored instance`);
      const placed: PlacedSymbol = {
        uuid: newUuid(),
        libId: def.libId,
        reference: part.attrs.name ?? '?',
        value: part.attrs.value ?? part.attrs.deviceset ?? '',
        footprint: def.footprint,
        x: num(instance, 'x'),
        y: -num(instance, 'y'),
        angle: -angle,
        ...(mirror ? { mirror: 'y' as const } : {}),
      };
      schematic.symbols.push(placed);
    }
    for (const net of kids(kid(sheet, 'nets'), 'net')) {
      for (const segment of kids(net, 'segment')) {
        for (const wire of kids(segment, 'wire')) {
          schematic.wires.push({
            uuid: newUuid(),
            points: [
              [num(wire, 'x1'), -num(wire, 'y1')],
              [num(wire, 'x2'), -num(wire, 'y2')],
            ],
          });
          if (num(wire, 'curve')) {
            report.approximated.push(`curved wire on net ${net.attrs.name} → straight`);
          }
        }
        for (const junction of kids(segment, 'junction')) {
          schematic.junctions.push({
            uuid: newUuid(),
            x: num(junction, 'x'),
            y: -num(junction, 'y'),
          });
        }
        for (const label of kids(segment, 'label')) {
          schematic.labels.push({
            uuid: newUuid(),
            text: net.attrs.name ?? '',
            x: num(label, 'x'),
            y: -num(label, 'y'),
            kind: 'label',
          });
        }
      }
    }
    for (const bus of kids(kid(sheet, 'busses'), 'bus')) {
      report.dropped.push(`bus ${bus.attrs.name} (bus entries not converted)`);
    }
  }
  schematic.embeddedSymbols = [...usedSymbols.values()];
  report.mapped.push(
    `${schematic.symbols.length} placed symbols`,
    `${schematic.wires.length} wires`,
    `${schematic.labels.length} net labels`,
    `${schematic.embeddedSymbols.length} embedded symbol definitions`,
  );
  return { schematic, report };
}

const EAGLE_BOARD_LAYERS: Record<number, string> = {
  1: 'F.Cu',
  2: 'In1.Cu',
  15: 'In2.Cu',
  16: 'B.Cu',
  20: 'Edge.Cuts',
  21: 'F.SilkS',
  22: 'B.SilkS',
  25: 'F.SilkS',
  26: 'B.SilkS',
  27: 'F.SilkS',
  28: 'B.SilkS',
  29: 'F.Mask',
  30: 'B.Mask',
  31: 'F.Paste',
  32: 'B.Paste',
  39: 'F.CrtYd',
  40: 'B.CrtYd',
  51: 'F.Fab',
  52: 'B.Fab',
};

/** Eagle `.brd` board (XML) → Dockflow board. */
export function importEagleBoard(text: string): { board: Board; report: ConversionReport } {
  const report = newReport('Eagle board (.brd)');
  const root = parseXml(text);
  const boardNode = kid(kid(root, 'drawing') ?? root, 'board');
  if (!boardNode) throw new Error('Not an Eagle board (no <board> element)');
  const libraries = parseEagleLibraries(kid(boardNode, 'libraries'), report);
  const board = emptyBoard();
  const elements = new Map<string, FootprintInstance>();
  for (const element of kids(kid(boardNode, 'elements'), 'element')) {
    const library = libraries.get(element.attrs.library ?? '');
    const def = library?.footprints.get(element.attrs.package ?? '');
    if (!def) {
      report.dropped.push(
        `${element.attrs.name}: package ${element.attrs.package} not in embedded libraries`,
      );
      continue;
    }
    const { angle, mirror } = parseEagleRot(element.attrs.rot);
    const footprint: FootprintInstance = {
      uuid: newUuid(),
      libId: def.name,
      reference: element.attrs.name ?? '?',
      value: element.attrs.value ?? '',
      x: num(element, 'x'),
      y: -num(element, 'y'),
      angle: mirror ? angle : -angle,
      layer: mirror ? 'B.Cu' : 'F.Cu',
      courtyardWidth: def.courtyard?.width ?? 2,
      courtyardHeight: def.courtyard?.height ?? 2,
      pads: def.pads.map(
        (pad): Pad => ({
          number: pad.number,
          type: pad.type === 'thru_hole' ? 'thru_hole' : 'smd',
          shape:
            pad.shape === 'circle'
              ? 'circle'
              : pad.shape === 'oval'
                ? 'oval'
                : pad.shape === 'roundrect'
                  ? 'roundrect'
                  : 'rect',
          x: pad.x,
          y: pad.y,
          width: pad.width,
          height: pad.height,
          ...(pad.drill ? { drill: pad.drill } : {}),
          layers: pad.layers,
          netId: 0,
        }),
      ),
    };
    elements.set(footprint.reference, footprint);
    board.footprints.push(footprint);
  }
  for (const wire of kids(kid(boardNode, 'plain'), 'wire')) {
    const layer = EAGLE_BOARD_LAYERS[num(wire, 'layer')];
    if (!layer) {
      report.dropped.push(`plain wire on Eagle layer ${wire.attrs.layer}`);
      continue;
    }
    board.graphics.push({
      uuid: newUuid(),
      kind: 'line',
      layer,
      start: [num(wire, 'x1'), -num(wire, 'y1')],
      end: [num(wire, 'x2'), -num(wire, 'y2')],
      width: num(wire, 'width', 0.1),
    });
  }
  for (const textNode of kids(kid(boardNode, 'plain'), 'text')) {
    const layer = EAGLE_BOARD_LAYERS[num(textNode, 'layer')] ?? 'F.SilkS';
    board.graphics.push({
      uuid: newUuid(),
      kind: 'text',
      layer,
      start: [num(textNode, 'x'), -num(textNode, 'y')],
      end: [num(textNode, 'x'), -num(textNode, 'y')],
      width: 0.15,
      text: textNode.text.trim(),
    });
  }
  for (const signal of kids(kid(boardNode, 'signals'), 'signal')) {
    const netId = netIdFor(board, signal.attrs.name ?? '');
    for (const contact of kids(signal, 'contactref')) {
      const footprint = elements.get(contact.attrs.element ?? '');
      const pad = footprint?.pads.find((candidate) => candidate.number === contact.attrs.pad);
      if (pad) pad.netId = netId;
      else report.dropped.push(`contact ${contact.attrs.element}.${contact.attrs.pad}`);
    }
    for (const wire of kids(signal, 'wire')) {
      const layer = EAGLE_BOARD_LAYERS[num(wire, 'layer')];
      if (!layer?.endsWith('.Cu')) continue;
      board.tracks.push({
        uuid: newUuid(),
        start: [num(wire, 'x1'), -num(wire, 'y1')],
        end: [num(wire, 'x2'), -num(wire, 'y2')],
        width: num(wire, 'width', 0.25),
        layer,
        netId,
      });
    }
    for (const via of kids(signal, 'via')) {
      const drill = num(via, 'drill', 0.3);
      board.vias.push({
        uuid: newUuid(),
        x: num(via, 'x'),
        y: -num(via, 'y'),
        size: num(via, 'diameter') || drill + 0.3,
        drill,
        layers: ['F.Cu', 'B.Cu'],
        netId,
      });
    }
    for (const polygon of kids(signal, 'polygon')) {
      const layer = EAGLE_BOARD_LAYERS[num(polygon, 'layer')];
      if (!layer?.endsWith('.Cu')) continue;
      board.zones.push({
        uuid: newUuid(),
        netId,
        layer,
        priority: 0,
        clearance: num(polygon, 'isolate', 0.2),
        polygon: kids(polygon, 'vertex').map(
          (vertex) => [num(vertex, 'x'), -num(vertex, 'y')] as [number, number],
        ),
      });
      report.approximated.push(
        `polygon pour on ${signal.attrs.name} imported as zone outline (refill to recompute)`,
      );
    }
  }
  report.mapped.push(
    `${board.footprints.length} footprints`,
    `${board.tracks.length} tracks`,
    `${board.vias.length} vias`,
    `${board.zones.length} zones`,
    `${board.graphics.length} graphics`,
    `${board.nets.length - 1} nets`,
  );
  return { board, report };
}
