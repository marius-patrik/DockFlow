import { defaultPinConflict } from './default-pin-conflict';
import { pinConflictKey } from './pin-conflict-key';
import {
  compileNets,
  duplicateReferences,
  type ErcMarker,
  placedPins,
  type Schematic,
} from './schematic';
import { DRIVERS, type ErcOptions, NEEDS_DRIVER } from './schematic-checks';

function editDistance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) (rows[0] as number[])[j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      (rows[i] as number[])[j] = Math.min(
        ((rows[i - 1] as number[])[j] as number) + 1,
        ((rows[i] as number[])[j - 1] as number) + 1,
        ((rows[i - 1] as number[])[j - 1] as number) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return (rows[a.length] as number[])[b.length] as number;
}

/**
 * Expanded ERC: duplicate/unannotated references, unconnected and
 * undriven pins, pin conflicts, power-pin drive, dangling labels,
 * missing footprints, off-grid wire endpoints, similar-label typos and
 * net-name case conflicts. No-connect markers suppress pin checks.
 */
export function runErcFull(schematic: Schematic, options: ErcOptions = {}): ErcMarker[] {
  const markers: ErcMarker[] = [];
  const push = (marker: ErcMarker) => markers.push(marker);
  const nets = compileNets(schematic);
  const noConnects = new Set(
    schematic.noConnects.map((nc) => `${Math.round(nc.x * 1000)},${Math.round(nc.y * 1000)}`),
  );
  const pinInfo = new Map<string, { electricalType: string; x: number; y: number }>();
  for (const placed of schematic.symbols) {
    for (const pin of placedPins(schematic, placed)) {
      pinInfo.set(`${placed.reference}:${pin.number}`, pin);
    }
  }

  for (const placed of schematic.symbols) {
    if (placed.reference.startsWith('#')) continue;
    if (placed.reference.includes('?') || !/\d+$/.test(placed.reference)) {
      push({
        severity: 'error',
        rule: 'unannotated_reference',
        reference: placed.reference,
        x: placed.x,
        y: placed.y,
        uuid: placed.uuid,
        message: `${placed.reference} is not annotated`,
      });
    }
    if (!placed.footprint && !placed.libId.startsWith('power:') && (placed.unit ?? 1) === 1) {
      push({
        severity: 'warning',
        rule: 'missing_footprint',
        reference: placed.reference,
        x: placed.x,
        y: placed.y,
        uuid: placed.uuid,
        message: `${placed.reference} has no footprint assigned`,
      });
    }
  }
  for (const reference of duplicateReferences(schematic)) {
    push({
      severity: 'error',
      rule: 'duplicate_reference',
      reference,
      ...(() => {
        const first = schematic.symbols.find((symbol) => symbol.reference === reference);
        return first ? { x: first.x, y: first.y, uuid: first.uuid } : {};
      })(),
      message: `Reference ${reference} is used more than once`,
    });
  }

  for (const net of nets) {
    const types = net.pins.map(
      (pin) => pinInfo.get(`${pin.reference}:${pin.pin}`)?.electricalType ?? 'passive',
    );
    net.pins.forEach((pin, index) => {
      const info = pinInfo.get(`${pin.reference}:${pin.pin}`);
      const suppressed =
        info && noConnects.has(`${Math.round(info.x * 1000)},${Math.round(info.y * 1000)}`);
      if (suppressed) return;
      if (net.pins.length === 1 && net.labels.length === 0) {
        push({
          severity: 'warning',
          rule: 'unconnected_pin',
          reference: pin.reference,
          x: info?.x,
          y: info?.y,
          message: `Pin ${pin.pin} of ${pin.reference} is not connected`,
        });
      }
      const type = types[index] as string;
      if (NEEDS_DRIVER.has(type) && !types.some((other, i) => i !== index && DRIVERS.has(other))) {
        push({
          severity: type === 'power_in' ? 'error' : 'warning',
          rule: type === 'power_in' ? 'power_pin_not_driven' : 'pin_not_driven',
          reference: pin.reference,
          x: info?.x,
          y: info?.y,
          message: `Pin ${pin.pin} of ${pin.reference} (${type}) is not driven on net ${net.name}`,
        });
      }
      for (let other = index + 1; other < net.pins.length; other++) {
        const otherType = types[other] as string;
        const verdict =
          options.pinConflicts?.[pinConflictKey(type, otherType)] ??
          defaultPinConflict(type, otherType);
        if (verdict !== 'ok') {
          const otherPin = net.pins[other] as { reference: string; pin: string };
          push({
            severity: verdict,
            rule: 'pin_conflict',
            reference: pin.reference,
            x: info?.x,
            y: info?.y,
            message: `${type} pin ${pin.pin} of ${pin.reference} conflicts with ${otherType} pin ${otherPin.pin} of ${otherPin.reference} on net ${net.name}`,
          });
        }
      }
    });
    if (net.pins.length === 0 && net.labels.length > 0) {
      push({
        severity: 'warning',
        rule: 'label_not_connected',
        ...(() => {
          const label = schematic.labels.find((entry) => entry.text === net.labels[0]);
          return label ? { x: label.x, y: label.y, uuid: label.uuid } : {};
        })(),
        message: `Label ${net.labels[0]} is not connected to any pin`,
      });
    }
  }

  const grid = options.gridMm ?? 1.27;
  for (const wire of schematic.wires) {
    for (const [x, y] of wire.points) {
      const off = (value: number) => Math.abs(value / grid - Math.round(value / grid)) > 0.01;
      if (off(x) || off(y)) {
        push({
          severity: 'warning',
          rule: 'wire_endpoint_off_grid',
          x,
          y,
          uuid: wire.uuid,
          message: `Wire endpoint (${x}, ${y}) is off the ${grid} mm grid`,
        });
      }
    }
  }

  const labelNames = [...new Set(schematic.labels.map((label) => label.text))];
  for (let i = 0; i < labelNames.length; i++) {
    for (let j = i + 1; j < labelNames.length; j++) {
      const a = labelNames[i] as string;
      const b = labelNames[j] as string;
      if (a.toLowerCase() === b.toLowerCase()) {
        push({
          severity: 'warning',
          rule: 'net_name_case_conflict',
          message: `Net names ${a} and ${b} differ only by case`,
        });
      } else if (Math.min(a.length, b.length) >= 3 && editDistance(a, b) === 1) {
        push({
          severity: 'warning',
          rule: 'similar_labels',
          message: `Labels ${a} and ${b} are similar — possible typo`,
        });
      }
    }
  }

  const exclusions = options.exclusions ?? [];
  return markers
    .filter(
      (marker) =>
        !exclusions.some(
          (exclusion) =>
            exclusion.rule === marker.rule &&
            (exclusion.reference === undefined || exclusion.reference === marker.reference) &&
            (exclusion.message === undefined || exclusion.message === marker.message),
        ),
    )
    .flatMap((marker) => {
      const severity = options.severities?.[marker.rule];
      if (severity === 'ignore') return [];
      return [{ ...marker, severity: severity ?? marker.severity }];
    });
}
