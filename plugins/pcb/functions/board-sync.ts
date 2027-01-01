/**
 * Schematic ↔ board synchronisation (slice 31, contract
 * .agents/requirements/kicad-board-sync.md): forward annotation with options and
 * a change-report preview, back-annotation, and cross-probing lookups.
 * Pure functions over the schematic/board models; the panel and the
 * `kicad.boardSync.*` procedures share this engine.
 */
import {
  type Board,
  type FootprintInstance,
  instantiateFootprint,
  netIdFor,
  netName,
} from './board';
import { compileNets, type PlacedSymbol, type Schematic } from './schematic';

export interface ForwardOptions {
  matchBy?: 'reference' | 'path';
  reassignFootprints?: boolean;
  deleteExtraFootprints?: boolean;
}

export interface BackOptions {
  references?: boolean;
  values?: boolean;
  footprints?: boolean;
}

export interface SyncChange {
  reference: string;
  field: 'reference' | 'value' | 'footprint' | 'net';
  from: string;
  to: string;
}

export interface SyncReport {
  added: string[];
  removed: string[];
  changed: SyncChange[];
  unchanged: string[];
  keptExtra: string[];
  warnings: string[];
}

const emptyReport = (): SyncReport => ({
  added: [],
  removed: [],
  changed: [],
  unchanged: [],
  keptExtra: [],
  warnings: [],
});

/** Symbols that belong on the board, one per reference (multi-unit). */
export function boardSymbols(schematic: Schematic): {
  wanted: PlacedSymbol[];
  warnings: string[];
} {
  const warnings: string[] = [];
  const seen = new Map<string, PlacedSymbol>();
  for (const symbol of schematic.symbols) {
    if (symbol.reference.startsWith('#') || symbol.onBoard === false) continue;
    if (!symbol.footprint) {
      warnings.push(`${symbol.reference}: no footprint assigned, not placed on board`);
      continue;
    }
    const existing = seen.get(symbol.reference);
    if (existing) {
      if (existing.uuid !== symbol.uuid && (symbol.unit ?? 1) === 1 && (existing.unit ?? 1) === 1)
        warnings.push(`${symbol.reference}: duplicate reference in schematic`);
      continue;
    }
    seen.set(symbol.reference, symbol);
  }
  return { wanted: [...seen.values()], warnings };
}

function matchFootprint(
  board: Board,
  symbol: PlacedSymbol,
  matchBy: 'reference' | 'path',
  claimed: Set<string>,
): FootprintInstance | undefined {
  if (matchBy === 'path') {
    const byPath = board.footprints.find(
      (fp) => fp.symbolPath === `/${symbol.uuid}` && !claimed.has(fp.uuid),
    );
    if (byPath) return byPath;
  }
  return board.footprints.find((fp) => fp.reference === symbol.reference && !claimed.has(fp.uuid));
}

function padNetNames(schematic: Schematic): Map<string, string> {
  const map = new Map<string, string>();
  for (const net of compileNets(schematic))
    for (const pin of net.pins) map.set(`${pin.reference}.${pin.pin}`, net.name);
  return map;
}

/** Change report for forward annotation, without mutating anything. */
export function planForwardAnnotation(
  board: Board,
  schematic: Schematic,
  options: ForwardOptions = {},
): SyncReport {
  const matchBy = options.matchBy ?? 'reference';
  const reassign = options.reassignFootprints ?? true;
  const deleteExtra = options.deleteExtraFootprints ?? true;
  const report = emptyReport();
  const { wanted, warnings } = boardSymbols(schematic);
  report.warnings.push(...warnings);
  const padNet = padNetNames(schematic);
  const claimed = new Set<string>();
  for (const symbol of wanted) {
    const footprint = matchFootprint(board, symbol, matchBy, claimed);
    if (!footprint) {
      report.added.push(symbol.reference);
      continue;
    }
    claimed.add(footprint.uuid);
    let touched = false;
    if (footprint.reference !== symbol.reference) {
      report.changed.push({
        reference: symbol.reference,
        field: 'reference',
        from: footprint.reference,
        to: symbol.reference,
      });
      touched = true;
    }
    if (footprint.value !== symbol.value) {
      report.changed.push({
        reference: symbol.reference,
        field: 'value',
        from: footprint.value,
        to: symbol.value,
      });
      touched = true;
    }
    if (footprint.libId !== symbol.footprint) {
      if (reassign) {
        report.changed.push({
          reference: symbol.reference,
          field: 'footprint',
          from: footprint.libId,
          to: symbol.footprint,
        });
        touched = true;
      } else {
        report.warnings.push(
          `${symbol.reference}: schematic footprint ${symbol.footprint} differs from placed ${footprint.libId} (reassign off, kept)`,
        );
      }
    }
    for (const pad of footprint.pads) {
      const wantedNet = padNet.get(`${symbol.reference}.${pad.number}`) ?? '';
      if (netName(board, pad.netId) !== wantedNet) {
        report.changed.push({
          reference: symbol.reference,
          field: 'net',
          from: `${pad.number}:${netName(board, pad.netId) || '—'}`,
          to: `${pad.number}:${wantedNet || '—'}`,
        });
        touched = true;
      }
    }
    if (!touched) report.unchanged.push(symbol.reference);
  }
  for (const footprint of board.footprints) {
    if (claimed.has(footprint.uuid)) continue;
    if (deleteExtra && !footprint.locked) report.removed.push(footprint.reference);
    else {
      report.keptExtra.push(footprint.reference);
      if (deleteExtra && footprint.locked)
        report.warnings.push(`${footprint.reference}: locked footprint kept (not in schematic)`);
    }
  }
  return report;
}

/** Forward annotation: schematic → board, placement/routing preserved. */
export function applyForwardAnnotation(
  board: Board,
  schematic: Schematic,
  options: ForwardOptions = {},
): { board: Board; report: SyncReport } {
  const matchBy = options.matchBy ?? 'reference';
  const reassign = options.reassignFootprints ?? true;
  const deleteExtra = options.deleteExtraFootprints ?? true;
  const report = planForwardAnnotation(board, schematic, options);
  const next: Board = structuredClone(board);
  next.preserved = board.preserved;
  const { wanted } = boardSymbols(schematic);
  const padNet = padNetNames(schematic);
  const claimed = new Set<string>();
  let slot = next.footprints.length;
  for (const symbol of wanted) {
    let footprint = matchFootprint(next, symbol, matchBy, claimed);
    if (!footprint) {
      footprint = instantiateFootprint(
        symbol.footprint,
        symbol.reference,
        symbol.value,
        20 + (slot % 8) * 12,
        20 + Math.floor(slot / 8) * 12,
      );
      slot++;
      next.footprints.push(footprint);
    } else {
      if (reassign && footprint.libId !== symbol.footprint) {
        const fresh = instantiateFootprint(
          symbol.footprint,
          symbol.reference,
          symbol.value,
          footprint.x,
          footprint.y,
        );
        footprint.libId = fresh.libId;
        footprint.pads = fresh.pads;
        footprint.courtyardWidth = fresh.courtyardWidth;
        footprint.courtyardHeight = fresh.courtyardHeight;
      }
      footprint.reference = symbol.reference;
      footprint.value = symbol.value;
    }
    footprint.symbolPath = `/${symbol.uuid}`;
    claimed.add(footprint.uuid);
    for (const pad of footprint.pads) {
      const name = padNet.get(`${symbol.reference}.${pad.number}`);
      pad.netId = name ? netIdFor(next, name) : 0;
    }
  }
  if (deleteExtra)
    next.footprints = next.footprints.filter((fp) => claimed.has(fp.uuid) || fp.locked);
  return { board: next, report };
}

/** Back-annotation: reference/value/footprint changes PCB → schematic. */
export function backAnnotate(
  board: Board,
  schematic: Schematic,
  options: BackOptions = {},
): { schematic: Schematic; report: SyncReport } {
  const report = emptyReport();
  const next: Schematic = structuredClone(schematic);
  next.preserved = schematic.preserved;
  const references = new Set(next.symbols.map((s) => s.reference));
  for (const footprint of board.footprints) {
    const symbol =
      next.symbols.find((s) => footprint.symbolPath === `/${s.uuid}`) ??
      next.symbols.find((s) => s.reference === footprint.reference);
    if (!symbol) {
      report.warnings.push(`${footprint.reference}: footprint has no schematic symbol`);
      continue;
    }
    let touched = false;
    if ((options.references ?? true) && footprint.reference !== symbol.reference) {
      if (references.has(footprint.reference)) {
        report.warnings.push(
          `${symbol.reference} → ${footprint.reference}: refused, reference already used in schematic`,
        );
      } else {
        report.changed.push({
          reference: footprint.reference,
          field: 'reference',
          from: symbol.reference,
          to: footprint.reference,
        });
        references.delete(symbol.reference);
        references.add(footprint.reference);
        for (const unit of next.symbols.filter((s) => s.uuid === symbol.uuid))
          unit.reference = footprint.reference;
        symbol.reference = footprint.reference;
        touched = true;
      }
    }
    if ((options.values ?? true) && footprint.value !== symbol.value) {
      report.changed.push({
        reference: symbol.reference,
        field: 'value',
        from: symbol.value,
        to: footprint.value,
      });
      symbol.value = footprint.value;
      touched = true;
    }
    if ((options.footprints ?? true) && footprint.libId !== symbol.footprint) {
      report.changed.push({
        reference: symbol.reference,
        field: 'footprint',
        from: symbol.footprint,
        to: footprint.libId,
      });
      symbol.footprint = footprint.libId;
      touched = true;
    }
    if (!touched) report.unchanged.push(symbol.reference);
  }
  return { schematic: next, report };
}

export function footprintForSymbol(
  board: Board,
  symbol: PlacedSymbol,
): FootprintInstance | undefined {
  return (
    board.footprints.find((fp) => fp.symbolPath === `/${symbol.uuid}`) ??
    board.footprints.find((fp) => fp.reference === symbol.reference)
  );
}

export function symbolForFootprint(
  schematic: Schematic,
  footprint: FootprintInstance,
): PlacedSymbol | undefined {
  return (
    schematic.symbols.find((s) => footprint.symbolPath === `/${s.uuid}`) ??
    schematic.symbols.find((s) => s.reference === footprint.reference)
  );
}

export function syncReportText(report: SyncReport, direction: 'forward' | 'back'): string {
  const lines = [
    direction === 'forward'
      ? 'Update PCB from schematic — change report'
      : 'Back-annotate schematic from PCB — change report',
    '',
    `Added: ${report.added.length ? report.added.join(', ') : 'none'}`,
    `Removed: ${report.removed.length ? report.removed.join(', ') : 'none'}`,
    `Kept extra: ${report.keptExtra.length ? report.keptExtra.join(', ') : 'none'}`,
    `Unchanged: ${report.unchanged.length}`,
    '',
    'Changes:',
    ...(report.changed.length
      ? report.changed.map((c) => `  ${c.reference} ${c.field}: ${c.from} → ${c.to}`)
      : ['  none']),
    '',
    'Warnings:',
    ...(report.warnings.length ? report.warnings.map((w) => `  ${w}`) : ['  none']),
  ];
  return lines.join('\n');
}
