/**
 * Schematic annotation, expanded ERC and netlist export (slice 5).
 * Pure functions over the schematic model: the panel, the server API
 * (auto-MCP) and tests all call the same code.
 */
import {
  compileNets,
  duplicateReferences,
  type ErcMarker,
  type PlacedSymbol,
  placedPins,
  type Schematic,
  symbolDefFor,
} from './schematic';
import { symbolUnitCount } from './symbol-library';

export interface AnnotateOptions {
  /** Annotate every symbol, or only these uuids. */
  scope?: 'all' | 'selected' | undefined;
  selectedUuids?: string[] | undefined;
  /** Numbering order across the sheet. */
  order?: 'x-then-y' | 'y-then-x' | undefined;
  /** Keep valid existing references, or renumber everything in scope. */
  existing?: 'keep' | 'reset' | undefined;
  /** Reuse numbers freed by deletions instead of appending after the max. */
  fillGaps?: boolean | undefined;
}

export interface AnnotationChange {
  uuid: string;
  from: string;
  to: string;
}

const REFERENCE_PATTERN = /^([A-Za-z#]+)(\d+)?(\?)?$/;

export function referencePrefix(reference: string): string {
  const match = REFERENCE_PATTERN.exec(reference.trim());
  return match ? (match[1] as string) : reference.replace(/[\d?]+$/, '') || 'U';
}

/**
 * Annotate references KiCad-style: power symbols (#…) are untouched,
 * multi-unit placements sharing a uuid keep one reference, numbering
 * follows sheet position, and kept references reserve their numbers.
 */
export function annotateSchematic(
  schematic: Schematic,
  options: AnnotateOptions = {},
): { schematic: Schematic; changes: AnnotationChange[] } {
  const scope = options.scope ?? 'all';
  const selected = new Set(options.selectedUuids ?? []);
  const inScope = (symbol: PlacedSymbol) =>
    !symbol.reference.startsWith('#') && (scope === 'all' || selected.has(symbol.uuid));
  const keep = (options.existing ?? 'keep') === 'keep';
  const fillGaps = options.fillGaps ?? true;

  const used = new Map<string, Set<number>>();
  const reserve = (reference: string) => {
    const match = REFERENCE_PATTERN.exec(reference);
    if (!match?.[2]) return;
    const prefix = match[1] as string;
    if (!used.has(prefix)) used.set(prefix, new Set());
    used.get(prefix)?.add(Number(match[2]));
  };
  for (const symbol of schematic.symbols) {
    if (!inScope(symbol) || (keep && !symbol.reference.includes('?'))) reserve(symbol.reference);
  }

  const ordered = schematic.symbols
    .filter(inScope)
    .filter((symbol) => !keep || symbol.reference.includes('?') || !/\d+$/.test(symbol.reference))
    .sort((a, b) =>
      options.order === 'y-then-x' ? a.y - b.y || a.x - b.x : a.x - b.x || a.y - b.y,
    );

  const assigned = new Map<string, string>();
  const packageReference = new Map<string, string>();
  const changes: AnnotationChange[] = [];
  for (const symbol of ordered) {
    if (assigned.has(symbol.uuid)) continue;
    // Units of one package (same library symbol + shared reference, any
    // unit) annotate as a single reference.
    const packageKey = `${symbol.libId}\u0000${symbol.reference}`;
    const shared = packageReference.get(packageKey);
    const def = symbolDefFor(schematic, symbol.libId);
    if (shared && def && symbolUnitCount(def) > 1) {
      assigned.set(symbol.uuid, shared);
      if (shared !== symbol.reference)
        changes.push({ uuid: symbol.uuid, from: symbol.reference, to: shared });
      continue;
    }
    const prefix =
      referencePrefix(symbol.reference) ||
      symbolDefFor(schematic, symbol.libId)?.referencePrefix ||
      'U';
    const taken = used.get(prefix) ?? new Set<number>();
    used.set(prefix, taken);
    let number = fillGaps ? 1 : Math.max(0, ...taken) + 1;
    while (taken.has(number)) number++;
    taken.add(number);
    const to = `${prefix}${number}`;
    assigned.set(symbol.uuid, to);
    if (!packageReference.has(packageKey)) packageReference.set(packageKey, to);
    if (to !== symbol.reference) changes.push({ uuid: symbol.uuid, from: symbol.reference, to });
  }

  return {
    schematic: {
      ...schematic,
      symbols: schematic.symbols.map((symbol) =>
        assigned.has(symbol.uuid)
          ? { ...symbol, reference: assigned.get(symbol.uuid) as string }
          : symbol,
      ),
    },
    changes,
  };
}

export type ErcSeverity = 'error' | 'warning' | 'ignore';

export interface ErcOptions {
  /** Per-rule severity override; `ignore` suppresses the rule. */
  severities?: Record<string, ErcSeverity> | undefined;
  /** Excluded markers, matched by rule + reference (or rule + message). */
  exclusions?:
    | Array<{
        rule: string;
        reference?: string | undefined;
        message?: string | undefined;
        comment?: string | undefined;
      }>
    | undefined;
  /** Sheet grid for the off-grid check, mm. */
  gridMm?: number | undefined;
  /** Pin-conflict overrides keyed `typeA|typeB` (sorted pair). */
  pinConflicts?: Record<string, 'error' | 'warning' | 'ok'> | undefined;
}

/** KiCad pin-conflict matrix (error pairs), keyed by electrical type. */
const PIN_CONFLICTS: Record<string, string[]> = {
  output: ['output', 'power_out', 'open_collector', 'open_emitter'],
  power_out: ['output', 'power_out', 'open_collector', 'open_emitter'],
  open_collector: ['output', 'power_out'],
  open_emitter: ['output', 'power_out'],
  bidirectional: [],
  tri_state: ['output', 'power_out'],
};
export function pinConflictKey(a: string, b: string): string {
  return [a, b].sort().join('|');
}

/** Default pin-conflict verdict for a pair of electrical types. */
export function defaultPinConflict(a: string, b: string): 'error' | 'warning' | 'ok' {
  return PIN_CONFLICTS[a]?.includes(b) || PIN_CONFLICTS[b]?.includes(a) ? 'error' : 'ok';
}

const DRIVERS = new Set(['output', 'power_out', 'bidirectional', 'tri_state', 'passive']);
const NEEDS_DRIVER = new Set(['input', 'power_in']);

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

export function ercReport(markers: ErcMarker[], format: 'text' | 'json'): string {
  if (format === 'json') {
    return `${JSON.stringify(
      {
        errors: markers.filter((m) => m.severity === 'error').length,
        warnings: markers.filter((m) => m.severity === 'warning').length,
        markers,
      },
      null,
      2,
    )}\n`;
  }
  const lines = markers.map(
    (marker) =>
      `${marker.severity.toUpperCase()} [${marker.rule}]${marker.reference ? ` ${marker.reference}:` : ''} ${marker.message}`,
  );
  return `${lines.length ? lines.join('\n') : 'ERC clean'}\n`;
}

export type NetlistFormat = 'kicad' | 'cadstar' | 'orcadpcb2' | 'pads' | 'spice';

const spiceName = (name: string) => name.replace(/[^A-Za-z0-9_]/g, '_');

/** Netlist export in KiCad, Cadstar, OrCAD PCB II, PADS and SPICE dialects. */
export function exportNetlist(schematic: Schematic, format: NetlistFormat): string {
  const nets = compileNets(schematic).filter((net) => net.pins.length > 0);
  const components = schematic.symbols.filter((symbol) => !symbol.reference.startsWith('#'));
  if (format === 'kicad') {
    const lines = ['(export (version "E")', '  (components'];
    for (const symbol of components) {
      lines.push(
        `    (comp (ref "${symbol.reference}") (value "${symbol.value}") (footprint "${symbol.footprint}") (libsource (lib "${symbol.libId.split(':')[0] ?? ''}") (part "${symbol.libId.split(':')[1] ?? symbol.libId}")))`,
      );
    }
    lines.push('  )', '  (nets');
    nets.forEach((net, index) => {
      const nodes = net.pins
        .map((pin) => `(node (ref "${pin.reference}") (pin "${pin.pin}"))`)
        .join(' ');
      lines.push(`    (net (code "${index + 1}") (name "${net.name}") ${nodes})`);
    });
    lines.push('  )', ')');
    return `${lines.join('\n')}\n`;
  }
  if (format === 'spice') {
    const lines = ['* Dockflow SPICE netlist'];
    for (const symbol of components) {
      const nodes = placedPins(schematic, symbol).map((pin) => {
        const net = nets.find((candidate) =>
          candidate.pins.some((p) => p.reference === symbol.reference && p.pin === pin.number),
        );
        return spiceName(net?.name ?? `NC_${symbol.reference}_${pin.number}`);
      });
      lines.push(`${symbol.reference} ${nodes.join(' ')} ${symbol.value || symbol.libId}`);
    }
    lines.push('.end');
    return `${lines.join('\n')}\n`;
  }
  if (format === 'pads') {
    const lines = ['*PADS-PCB*', '*PART*'];
    for (const symbol of components) lines.push(`${symbol.reference} ${symbol.footprint || 'DIP'}`);
    lines.push('*NET*');
    for (const net of nets) {
      lines.push(`*SIGNAL* ${net.name}`);
      lines.push(net.pins.map((pin) => `${pin.reference}.${pin.pin}`).join(' '));
    }
    lines.push('*END*');
    return `${lines.join('\n')}\n`;
  }
  if (format === 'cadstar') {
    const lines = ['# Cadstar netlist (Dockflow)'];
    for (const symbol of components) {
      lines.push(`PART ${symbol.reference} ${symbol.footprint || 'UNKNOWN'} ${symbol.value}`);
    }
    for (const net of nets) {
      lines.push(
        `NET ${net.name} ${net.pins.map((pin) => `${pin.reference}.${pin.pin}`).join(' ')}`,
      );
    }
    return `${lines.join('\n')}\n`;
  }
  // orcadpcb2
  const lines = ['( { OrCAD PCB II netlist (Dockflow) }'];
  for (const symbol of components) {
    lines.push(`  ( ${symbol.reference} ${symbol.footprint || 'DIP'} ${symbol.value} )`);
  }
  for (const net of nets) {
    lines.push(
      `  ( Net ${net.name} ${net.pins.map((pin) => `${pin.reference}-${pin.pin}`).join(' ')} )`,
    );
  }
  lines.push(')');
  return `${lines.join('\n')}\n`;
}
