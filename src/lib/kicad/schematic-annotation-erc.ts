/**
 * Schematic annotation + ERC editor depth (slice 30): hierarchy-wide
 * annotation (scope/order/numbering, multi-unit packages as one
 * reference), manual reference editing with duplicate detection, the
 * editable pin-conflict matrix, project ERC with click-to-locate
 * markers, and stored exclusions/severities. Pure functions over the
 * schematic model; panel, server API (auto-MCP) and tests share them.
 */
import {
  defaultErcSettings,
  duplicateReferences,
  type ErcMarker,
  type ErcSettings,
  type PlacedSymbol,
  type Schematic,
  symbolDefFor,
} from './schematic';
import {
  annotateSchematic,
  defaultPinConflict,
  pinConflictKey,
  referencePrefix,
  runErcFull,
} from './schematic-checks';
import { hierarchyIssues } from './schematic-hierarchy';
import { symbolUnitCount } from './symbol-library';

export const PIN_ELECTRICAL_TYPES = [
  'input',
  'output',
  'bidirectional',
  'tri_state',
  'passive',
  'free',
  'unspecified',
  'power_in',
  'power_out',
  'open_collector',
  'open_emitter',
  'no_connect',
] as const;

export type PinConflictVerdict = 'error' | 'warning' | 'ok';

const SEVERITIES = new Set(['error', 'warning', 'ignore']);
const VERDICTS = new Set(['error', 'warning', 'ok']);

/** Junk-tolerant repair of persisted ERC settings. */
export function normalizeErcSettings(input: unknown): ErcSettings {
  const base = defaultErcSettings();
  if (!input || typeof input !== 'object') return base;
  const raw = input as Record<string, unknown>;
  if (raw.severities && typeof raw.severities === 'object') {
    for (const [rule, severity] of Object.entries(raw.severities as Record<string, unknown>)) {
      if (typeof severity === 'string' && SEVERITIES.has(severity)) {
        base.severities[rule.slice(0, 64)] = severity as ErcSettings['severities'][string];
      }
    }
  }
  if (Array.isArray(raw.exclusions)) {
    base.exclusions = raw.exclusions
      .filter(
        (entry): entry is Record<string, unknown> =>
          Boolean(entry) && typeof entry === 'object' && typeof entry.rule === 'string',
      )
      .slice(0, 10000)
      .map((entry) => ({
        rule: String(entry.rule).slice(0, 64),
        ...(typeof entry.reference === 'string' ? { reference: entry.reference.slice(0, 64) } : {}),
        ...(typeof entry.message === 'string' ? { message: entry.message.slice(0, 500) } : {}),
        ...(typeof entry.sheetPath === 'string'
          ? { sheetPath: entry.sheetPath.slice(0, 500) }
          : {}),
        comment: typeof entry.comment === 'string' ? entry.comment.slice(0, 500) : '',
      }));
  }
  if (raw.pinConflicts && typeof raw.pinConflicts === 'object') {
    for (const [key, verdict] of Object.entries(raw.pinConflicts as Record<string, unknown>)) {
      if (typeof verdict === 'string' && VERDICTS.has(verdict)) {
        base.pinConflicts[key.slice(0, 64)] = verdict as PinConflictVerdict;
      }
    }
  }
  if (typeof raw.gridMm === 'number' && raw.gridMm >= 0.01 && raw.gridMm <= 100) {
    base.gridMm = raw.gridMm;
  }
  return base;
}

/** Full pin-conflict matrix as data: verdict for every type pair. */
export function pinConflictMatrix(
  settings: ErcSettings,
): Array<{ a: string; b: string; verdict: PinConflictVerdict; overridden: boolean }> {
  const rows: Array<{ a: string; b: string; verdict: PinConflictVerdict; overridden: boolean }> =
    [];
  for (const a of PIN_ELECTRICAL_TYPES) {
    for (const b of PIN_ELECTRICAL_TYPES) {
      const override = settings.pinConflicts[pinConflictKey(a, b)];
      rows.push({
        a,
        b,
        verdict: override ?? defaultPinConflict(a, b),
        overridden: override !== undefined,
      });
    }
  }
  return rows;
}

export function setPinConflict(
  settings: ErcSettings,
  a: string,
  b: string,
  verdict: PinConflictVerdict | 'default',
): ErcSettings {
  const pinConflicts = { ...settings.pinConflicts };
  const key = pinConflictKey(a, b);
  if (verdict === 'default' || verdict === defaultPinConflict(a, b)) delete pinConflicts[key];
  else pinConflicts[key] = verdict;
  return { ...settings, pinConflicts };
}

export function setRuleSeverity(
  settings: ErcSettings,
  rule: string,
  severity: 'error' | 'warning' | 'ignore' | 'default',
): ErcSettings {
  const severities = { ...settings.severities };
  if (severity === 'default') delete severities[rule];
  else severities[rule] = severity;
  return { ...settings, severities };
}

export function excludeMarker(
  settings: ErcSettings,
  marker: ErcMarker,
  comment: string,
): ErcSettings {
  return {
    ...settings,
    exclusions: [
      ...settings.exclusions,
      {
        rule: marker.rule,
        ...(marker.reference ? { reference: marker.reference } : {}),
        message: marker.message,
        ...(marker.sheetPath ? { sheetPath: marker.sheetPath } : {}),
        comment: comment.slice(0, 500),
      },
    ],
  };
}

export function removeExclusion(settings: ErcSettings, index: number): ErcSettings {
  return { ...settings, exclusions: settings.exclusions.filter((_, i) => i !== index) };
}

export interface AnnotateProjectOptions {
  scope?: 'all' | 'selected' | 'sheet' | undefined;
  selectedUuids?: string[] | undefined;
  /** Sheet file for scope 'sheet'; absent = root sheet. */
  sheetFile?: string | undefined;
  order?: 'x-then-y' | 'y-then-x' | undefined;
  /** first-free reuses gaps; by-sheet numbers sheetIndex*100 + sequence. */
  numbering?: 'first-free' | 'by-sheet' | undefined;
  existing?: 'keep' | 'reset' | undefined;
  fillGaps?: boolean | undefined;
}

export interface ProjectAnnotationChange {
  uuid: string;
  from: string;
  to: string;
  sheetPath: string;
  sheetName: string;
}

interface SheetDocument {
  file: string | null;
  name: string;
  path: string;
  index: number;
  schematic: Schematic;
}

function sheetDocuments(root: Schematic): SheetDocument[] {
  const documents: SheetDocument[] = [
    { file: null, name: 'Root', path: '/', index: 0, schematic: root },
  ];
  let index = 1;
  for (const [file, schematic] of Object.entries(root.subsheets)) {
    const instance = root.sheets.find((sheet) => sheet.file === file);
    documents.push({
      file,
      name: instance?.name ?? file,
      path: instance ? `/${instance.uuid}` : `/${file}`,
      index: index++,
      schematic,
    });
  }
  return documents;
}

/**
 * Annotate across the hierarchy. Each sheet document is annotated with
 * the shared single-sheet engine; by-sheet numbering then renumbers the
 * changed references into the sheet's hundred block. Kept references on
 * other sheets reserve their numbers project-wide for first-free.
 */
export function annotateProject(
  root: Schematic,
  options: AnnotateProjectOptions = {},
): { schematic: Schematic; changes: ProjectAnnotationChange[] } {
  const scope = options.scope ?? 'all';
  const documents = sheetDocuments(root);
  const changes: ProjectAnnotationChange[] = [];
  const nextSubsheets: Record<string, Schematic> = { ...root.subsheets };
  let nextRoot = root;

  for (const document of documents) {
    const inScope =
      scope === 'all' ||
      scope === 'selected' ||
      (scope === 'sheet' && (options.sheetFile ?? null) === document.file);
    if (!inScope) continue;
    const result = annotateSchematic(document.schematic, {
      scope: scope === 'selected' ? 'selected' : 'all',
      selectedUuids: options.selectedUuids,
      order: options.order,
      existing: options.existing,
      fillGaps: options.fillGaps,
    });
    let annotated = result.schematic;
    let sheetChanges = result.changes;
    if ((options.numbering ?? 'first-free') === 'by-sheet' && sheetChanges.length > 0) {
      // Renumber changed references into this sheet's hundred block,
      // preserving the order the engine assigned them.
      const remap = new Map<string, string>();
      const counters = new Map<string, number>();
      for (const change of sheetChanges) {
        if (remap.has(change.to)) continue;
        const prefix = referencePrefix(change.to);
        const sequence = (counters.get(prefix) ?? 0) + 1;
        counters.set(prefix, sequence);
        remap.set(change.to, `${prefix}${document.index * 100 + sequence}`);
      }
      annotated = {
        ...annotated,
        symbols: annotated.symbols.map((symbol) =>
          remap.has(symbol.reference)
            ? { ...symbol, reference: remap.get(symbol.reference) as string }
            : symbol,
        ),
      };
      sheetChanges = sheetChanges.map((change) => ({
        ...change,
        to: remap.get(change.to) ?? change.to,
      }));
    }
    for (const change of sheetChanges) {
      changes.push({ ...change, sheetPath: document.path, sheetName: document.name });
    }
    if (document.file === null) nextRoot = { ...annotated, subsheets: nextSubsheets };
    else nextSubsheets[document.file] = annotated;
  }
  return { schematic: { ...nextRoot, subsheets: nextSubsheets }, changes };
}

const REFERENCE_EDIT_PATTERN = /^[A-Za-z][A-Za-z0-9_]*\d+\??$/;

/**
 * Manual reference edit with duplicate detection. Renaming one unit of
 * a multi-unit package renames every unit sharing the reference.
 * Throws a plain error on an invalid or duplicate reference.
 */
export function setReference(schematic: Schematic, uuid: string, reference: string): Schematic {
  const target = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (!target) throw new Error('Symbol not found');
  const next = reference.trim();
  if (target.reference.startsWith('#') || target.libId.startsWith('power:')) {
    throw new Error('Power symbol references are fixed');
  }
  if (next.startsWith('#')) throw new Error('References starting with # are power symbols');
  if (!REFERENCE_EDIT_PATTERN.test(next)) {
    throw new Error(`Reference "${next}" must be letters followed by a number, e.g. R12`);
  }
  const packageUuids = new Set(
    schematic.symbols
      .filter((symbol) => symbol.reference === target.reference && symbol.libId === target.libId)
      .map((symbol) => symbol.uuid),
  );
  const clash = schematic.symbols.find(
    (symbol) => symbol.reference === next && !packageUuids.has(symbol.uuid),
  );
  if (clash) {
    throw new Error(
      `Reference ${next} is already used by ${clash.value || clash.libId} — pick a free reference`,
    );
  }
  return {
    ...schematic,
    symbols: schematic.symbols.map((symbol) =>
      packageUuids.has(symbol.uuid) ? { ...symbol, reference: next } : symbol,
    ),
  };
}

export interface ErcProjectResult {
  markers: ErcMarker[];
  excluded: Array<ErcMarker & { comment: string }>;
  counts: { errors: number; warnings: number; excluded: number };
}

/**
 * Project ERC: per-sheet checks on root + subsheets with locations,
 * plus duplicate sheet names, dangling global labels, sheet-pin
 * mismatches and missing multi-unit units. Stored exclusions and
 * severity overrides from the root sheet's settings apply.
 */
export function runErcProject(root: Schematic, settingsInput?: ErcSettings): ErcProjectResult {
  const settings = normalizeErcSettings(settingsInput ?? root.ercSettings);
  const documents = sheetDocuments(root);
  const all: ErcMarker[] = [];

  for (const document of documents) {
    const markers = runErcFull(document.schematic, {
      severities: settings.severities,
      pinConflicts: settings.pinConflicts,
      gridMm: settings.gridMm,
    });
    for (const marker of markers) {
      all.push({ ...marker, sheetPath: document.path, sheetName: document.name });
    }
    // Missing units of multi-unit packages placed on this sheet.
    const byPackage = new Map<string, PlacedSymbol[]>();
    for (const symbol of document.schematic.symbols) {
      if (symbol.reference.startsWith('#')) continue;
      const key = `${symbol.libId} ${symbol.reference}`;
      byPackage.set(key, [...(byPackage.get(key) ?? []), symbol]);
    }
    for (const symbols of byPackage.values()) {
      const first = symbols[0] as PlacedSymbol;
      const def = symbolDefFor(document.schematic, first.libId);
      if (!def) continue;
      const unitCount = symbolUnitCount(def);
      if (unitCount <= 1) continue;
      const placedUnits = new Set(symbols.map((symbol) => symbol.unit ?? 1));
      const missing = Array.from({ length: unitCount }, (_, i) => i + 1).filter(
        (unit) => !placedUnits.has(unit),
      );
      // A power unit alone missing is common practice; still report,
      // severity config can ignore the rule.
      if (missing.length > 0 && placedUnits.size < unitCount) {
        all.push({
          severity: 'warning',
          rule: 'missing_unit',
          reference: first.reference,
          x: first.x,
          y: first.y,
          uuid: first.uuid,
          sheetPath: document.path,
          sheetName: document.name,
          message: `${first.reference} (${first.libId}) has unplaced unit${missing.length > 1 ? 's' : ''} ${missing.join(', ')} of ${unitCount}`,
        });
      }
    }
  }

  // Duplicate sheet names across the project.
  const sheetNames = new Map<string, number>();
  for (const document of documents) {
    for (const instance of document.schematic.sheets) {
      sheetNames.set(instance.name, (sheetNames.get(instance.name) ?? 0) + 1);
    }
  }
  for (const [name, count] of sheetNames) {
    if (count > 1) {
      all.push({
        severity: 'error',
        rule: 'duplicate_sheet_name',
        message: `Sheet name ${name} is used ${count} times`,
      });
    }
  }

  // Global labels occurring once project-wide dangle.
  const globalLabels = new Map<
    string,
    Array<{ document: SheetDocument; x: number; y: number; uuid: string }>
  >();
  for (const document of documents) {
    for (const label of document.schematic.labels) {
      if (label.kind !== 'global_label') continue;
      globalLabels.set(label.text, [
        ...(globalLabels.get(label.text) ?? []),
        { document, x: label.x, y: label.y, uuid: label.uuid },
      ]);
    }
  }
  for (const [text, occurrences] of globalLabels) {
    if (occurrences.length === 1) {
      const only = occurrences[0] as {
        document: SheetDocument;
        x: number;
        y: number;
        uuid: string;
      };
      all.push({
        severity: 'warning',
        rule: 'global_label_dangling',
        x: only.x,
        y: only.y,
        uuid: only.uuid,
        sheetPath: only.document.path,
        sheetName: only.document.name,
        message: `Global label ${text} appears only once in the project`,
      });
    }
  }

  // Sheet-pin / hierarchy mismatches.
  for (const issue of hierarchyIssues(root)) {
    if (issue.rule === 'duplicate_sheet_name') continue; // reported above
    all.push({
      severity: issue.severity,
      rule: issue.rule,
      sheetName: issue.sheet,
      message: issue.message,
    });
  }

  const withSeverities = all.flatMap((marker) => {
    const severity = settings.severities[marker.rule];
    if (severity === 'ignore') return [];
    return [{ ...marker, severity: severity ?? marker.severity }];
  });

  const markers: ErcMarker[] = [];
  const excluded: Array<ErcMarker & { comment: string }> = [];
  for (const marker of withSeverities) {
    const exclusion = settings.exclusions.find(
      (entry) =>
        entry.rule === marker.rule &&
        (entry.reference === undefined || entry.reference === marker.reference) &&
        (entry.message === undefined || entry.message === marker.message) &&
        (entry.sheetPath === undefined || entry.sheetPath === marker.sheetPath),
    );
    if (exclusion) excluded.push({ ...marker, comment: exclusion.comment });
    else markers.push(marker);
  }
  markers.sort(
    (a, b) =>
      (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1) ||
      a.rule.localeCompare(b.rule) ||
      a.message.localeCompare(b.message),
  );
  return {
    markers,
    excluded,
    counts: {
      errors: markers.filter((marker) => marker.severity === 'error').length,
      warnings: markers.filter((marker) => marker.severity === 'warning').length,
      excluded: excluded.length,
    },
  };
}

export { duplicateReferences };
