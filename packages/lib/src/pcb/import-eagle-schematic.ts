import type { XmlNode } from '@dockflow/lib/pcb/eagle-import';
import { kid } from '@dockflow/lib/pcb/eagle-import-kid';
import { kids } from '@dockflow/lib/pcb/eagle-import-kids';
import { num } from '@dockflow/lib/pcb/eagle-import-num';
import { parseEagleLibraries } from '@dockflow/lib/pcb/eagle-import-parse-eagle-libraries';
import type { ConversionReport } from '@dockflow/lib/pcb/import-export';
import { newReport } from '@dockflow/lib/pcb/new-report';
import { parseEagleRot } from '@dockflow/lib/pcb/parse-eagle-rot';
import { parseXml } from '@dockflow/lib/pcb/parse-xml';
import {
  emptySchematic,
  newUuid,
  type PlacedSymbol,
  type Schematic,
} from '@dockflow/lib/pcb/schematic';
import type { SymbolDef } from '@dockflow/lib/pcb/symbol-library';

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
