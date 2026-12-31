import { type Board, netIdFor } from './board';
import type { ConversionReport, ImportedNetlist } from './import-export';
import { newUuid } from './schematic';

/** Apply an imported netlist to a board: create/place footprints, assign pad nets. */
export function applyNetlistToBoard(
  board: Board,
  netlist: ImportedNetlist,
): { board: Board; report: ConversionReport } {
  const report = netlist.report;
  const next: Board = structuredClone(board);
  let column = 0;
  for (const component of netlist.components) {
    if (next.footprints.some((fp) => fp.reference === component.reference)) continue;
    next.footprints.push({
      uuid: newUuid(),
      libId: component.footprint || 'Netlist:PART',
      reference: component.reference,
      value: component.value,
      x: 20 + (column % 8) * 12,
      y: 20 + Math.floor(column / 8) * 12,
      angle: 0,
      layer: 'F.Cu',
      courtyardWidth: 5,
      courtyardHeight: 5,
      pads: [],
    });
    column += 1;
    report.approximated.push(`${component.reference} placed on a grid (netlist has no placement)`);
  }
  for (const net of netlist.nets) {
    const netId = netIdFor(next, net.name);
    for (const pin of net.pins) {
      const footprint = next.footprints.find((fp) => fp.reference === pin.reference);
      if (!footprint) {
        report.dropped.push(`net ${net.name}: unknown component ${pin.reference}`);
        continue;
      }
      let pad = footprint.pads.find((candidate) => candidate.number === pin.pin);
      if (!pad) {
        pad = {
          number: pin.pin,
          type: 'thru_hole',
          shape: 'circle',
          x: footprint.pads.length * 2.54 - 2.54,
          y: 0,
          width: 1.6,
          height: 1.6,
          drill: 0.8,
          layers: ['*.Cu', '*.Mask'],
          netId: 0,
        };
        footprint.pads.push(pad);
      }
      pad.netId = netId;
    }
  }
  return { board: next, report };
}
