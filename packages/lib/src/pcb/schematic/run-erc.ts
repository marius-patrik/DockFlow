import { compileNets } from '@dockflow/lib/pcb/schematic/compile-nets';
import { duplicateReferences } from '@dockflow/lib/pcb/schematic/duplicate-references';
import type { ErcMarker } from '@dockflow/lib/pcb/schematic/erc-marker';
import { placedPins } from '@dockflow/lib/pcb/schematic/placed-pins';
import type { Schematic } from '@dockflow/lib/pcb/schematic/schematic-types';

/** Basic ERC: duplicate references, unconnected pins, single-pin nets. */
export function runErc(schematic: Schematic): ErcMarker[] {
  const markers: ErcMarker[] = [];
  for (const reference of duplicateReferences(schematic)) {
    markers.push({
      severity: 'error',
      rule: 'duplicate_reference',
      reference,
      message: `Reference ${reference} is used more than once`,
    });
  }
  const noConnectKeys = new Set(
    schematic.noConnects.map((nc) => `${Math.round(nc.x * 1000)},${Math.round(nc.y * 1000)}`),
  );
  for (const net of compileNets(schematic)) {
    if (net.pins.length === 1 && net.labels.length === 0) {
      const only = net.pins[0] as { reference: string; pin: string };
      markers.push({
        severity: 'warning',
        rule: 'unconnected_pin',
        reference: only.reference,
        message: `Pin ${only.pin} of ${only.reference} is not connected`,
      });
    }
  }
  for (const placed of schematic.symbols) {
    for (const pin of placedPins(schematic, placed)) {
      if (noConnectKeys.has(`${Math.round(pin.x * 1000)},${Math.round(pin.y * 1000)}`)) continue;
      if (pin.electricalType === 'power_in' && !placed.libId.startsWith('power:')) {
        const net = compileNets(schematic).find((candidate) =>
          candidate.pins.some((p) => p.reference === placed.reference && p.pin === pin.number),
        );
        const drivenByFlag =
          net &&
          schematic.symbols.some(
            (candidate) =>
              candidate.libId === 'power:PWR_FLAG' &&
              net.pins.some((p) => p.reference === candidate.reference),
          );
        if (net && net.labels.length === 0 && !drivenByFlag) {
          markers.push({
            severity: 'error',
            rule: 'power_pin_not_driven',
            reference: placed.reference,
            message: `Power pin ${pin.name} of ${placed.reference} is not driven by a power net`,
          });
        }
      }
    }
  }
  return markers;
}
