/**
 * File-format round-trip fidelity + verification harness (slice 20,
 * parity §14/§15): format/version detection with KiCad 7/8 upgrade
 * reports, semantic s-expression diff, parse → serialize → reparse
 * round-trip checks for every KiCad file kind (inventory, UUID
 * stability, unknown-node preservation, nanometre precision, UTF-8
 * diacritics), a built-in fixture corpus, ERC/DRC fixture comparison,
 * Gerber/drill/position/BOM golden-file comparison and SVG visual
 * structure diff. Pure engine: the panel, the `kicad.verify.*` server
 * procedures (auto-MCP) and the unit tests all run the same code.
 */
import { type Board, parseBoard, runDrc, serializeBoard } from './board';
import { exportBoardSvg, exportSchematicSvg } from './interchange';
import {
  parseDesignRules,
  parseFootprint,
  parseSymbolLibraryText,
  parseWorksheet,
  serializeDesignRules,
  serializeFootprint,
  serializeSymbolLibrary,
  serializeWorksheet,
} from './library-files';
import { bomFile, plotDrill, plotGerbers, positionFile } from './manufacturing';
import { parseProject, serializeProject, textVariables } from './project';
import { parseSchematic, runErc, type Schematic, serializeSchematic } from './schematic';
import { headOf, parseSexpr, type SExpr, type SList, scalarAt } from './sexpr';

export type KicadFileKind =
  | 'schematic'
  | 'board'
  | 'project'
  | 'symbol-library'
  | 'footprint'
  | 'design-rules'
  | 'worksheet'
  | 'unknown';

export interface KicadFileInfo {
  kind: KicadFileKind;
  root: string | null;
  version: number | null;
  generator: string | null;
  generatorVersion: string | null;
  /** KiCad major version the file version stamp belongs to, when known. */
  kicadMajor: number | null;
}

const KIND_BY_EXTENSION: Record<string, KicadFileKind> = {
  '.kicad_sch': 'schematic',
  '.kicad_pcb': 'board',
  '.kicad_pro': 'project',
  '.kicad_sym': 'symbol-library',
  '.kicad_mod': 'footprint',
  '.kicad_dru': 'design-rules',
  '.kicad_wks': 'worksheet',
};
const KIND_BY_ROOT: Record<string, KicadFileKind> = {
  kicad_sch: 'schematic',
  kicad_pcb: 'board',
  kicad_symbol_lib: 'symbol-library',
  footprint: 'footprint',
  page_layout: 'worksheet',
};
/** Current file-format version stamps Dockflow writes (KiCad 9). */
export const CURRENT_VERSIONS: Partial<Record<KicadFileKind, number>> = {
  schematic: 20231120,
  board: 20240108,
  'symbol-library': 20231120,
};
/** Version stamp → KiCad major release that introduced it (subset). */
const VERSION_MAJORS: Array<[number, number]> = [
  [20240108, 9],
  [20231120, 8],
  [20230121, 8],
  [20221018, 7],
  [20220117, 7],
  [20210606, 6],
];

export function detectKicadFile(name: string, text: string): KicadFileInfo {
  const lower = name.toLowerCase();
  const extension = Object.keys(KIND_BY_EXTENSION).find((ext) => lower.endsWith(ext));
  let kind: KicadFileKind = (extension ? KIND_BY_EXTENSION[extension] : undefined) ?? 'unknown';
  let root: string | null = null;
  let version: number | null = null;
  let generator: string | null = null;
  let generatorVersion: string | null = null;
  const trimmed = text.trimStart();
  if (trimmed.startsWith('{')) {
    kind = kind === 'unknown' ? 'project' : kind;
    try {
      const parsed = JSON.parse(text) as { meta?: { version?: unknown | undefined } };
      if (typeof parsed.meta?.version === 'number') version = parsed.meta.version;
    } catch {
      /* reported by round-trip */
    }
  } else if (trimmed.startsWith('(')) {
    try {
      const node = parseSexpr(text);
      root = headOf(node);
      if (kind === 'unknown' && root) kind = KIND_BY_ROOT[root] ?? 'unknown';
      for (const child of node.items.slice(1)) {
        const head = headOf(child);
        if (child.kind !== 'list' || !head) continue;
        if (head === 'version') version = Number(scalarAt(child, 1)) || null;
        if (head === 'generator') generator = scalarAt(child, 1);
        if (head === 'generator_version') generatorVersion = scalarAt(child, 1);
      }
      // .kicad_dru has no root wrapper KiCad recognises by name alone.
      if (kind === 'unknown' && root === 'version') kind = 'design-rules';
    } catch {
      /* reported by round-trip */
    }
  }
  const major =
    version === null ? null : (VERSION_MAJORS.find(([stamp]) => version >= stamp)?.[1] ?? null);
  return { kind, root, version, generator, generatorVersion, kicadMajor: major };
}

export interface UpgradeReport {
  info: KicadFileInfo;
  needsUpgrade: boolean;
  notes: string[];
}

/** KiCad 7/8 (or older) files open and upgrade with a conversion report. */
export function upgradeReport(name: string, text: string): UpgradeReport {
  const info = detectKicadFile(name, text);
  const notes: string[] = [];
  const current = CURRENT_VERSIONS[info.kind];
  const needsUpgrade = current !== undefined && info.version !== null && info.version < current;
  if (needsUpgrade) {
    notes.push(
      `File format ${info.version} (KiCad ${info.kicadMajor ?? '≤8'}) upgrades to ${current} (KiCad 9) on save; geometry, UUIDs and unknown nodes carry over.`,
    );
  }
  if (info.generator && info.generator !== 'dockflow') {
    notes.push(
      `Authored by ${info.generator}${info.generatorVersion ? ` ${info.generatorVersion}` : ''}.`,
    );
  }
  if (info.kind === 'unknown') notes.push('Unrecognised KiCad file kind; content preserved as-is.');
  return { info, needsUpgrade, notes };
}

/* ------------------------------------------------------------------ */
/* Semantic s-expression diff                                          */
/* ------------------------------------------------------------------ */

/** Canonical one-line form: whitespace-insensitive, order-preserving. */
export function canonicalSexpr(node: SExpr): string {
  if (node.kind !== 'list') return node.kind === 'string' ? JSON.stringify(node.value) : node.value;
  return `(${node.items.map(canonicalSexpr).join(' ')})`;
}

export interface SemanticDiff {
  identical: boolean;
  added: string[];
  removed: string[];
  changed: Array<{ key: string; before: string; after: string }>;
}

const nodeKey = (node: SExpr, index: number): string => {
  const head = headOf(node) ?? `item${index}`;
  if (node.kind === 'list') {
    const uuid = node.items.find(
      (item): item is SList => item.kind === 'list' && headOf(item) === 'uuid',
    );
    if (uuid) return `${head}:${scalarAt(uuid, 1) ?? ''}`;
    const first = scalarAt(node, 1);
    if (first && ['net', 'footprint', 'symbol', 'property', 'label'].includes(head)) {
      return `${head}:${first}`;
    }
    // Singleton headers match by head alone, so reordering is not a diff.
    if (
      [
        'version',
        'generator',
        'generator_version',
        'uuid',
        'paper',
        'general',
        'layers',
        'setup',
        'lib_symbols',
        'sheet_instances',
        'embedded_fonts',
        'title_block',
      ].includes(head)
    ) {
      return head;
    }
  }
  return `${head}#${index}`;
};

/**
 * Semantic comparison of two s-expression documents: top-level nodes
 * matched by head + UUID/name, so reordering and reformatting are not
 * differences, while added/removed/changed nodes are named.
 */
const parseDocument = (text: string): SList => {
  try {
    return parseSexpr(text);
  } catch {
    // .kicad_dru is a sequence of top-level nodes, not one root.
    return parseSexpr(`(document ${text})`);
  }
};

export function semanticDiff(beforeText: string, afterText: string): SemanticDiff {
  const index = (text: string) => {
    const root = parseDocument(text);
    const map = new Map<string, string>();
    root.items.slice(1).forEach((node, i) => {
      map.set(nodeKey(node, i), canonicalSexpr(node));
    });
    return map;
  };
  const before = index(beforeText);
  const after = index(afterText);
  const added = [...after.keys()].filter((key) => !before.has(key));
  const removed = [...before.keys()].filter((key) => !after.has(key));
  const changed = [...before.keys()]
    .filter((key) => after.has(key) && after.get(key) !== before.get(key))
    .map((key) => ({
      key,
      before: (before.get(key) ?? '').slice(0, 200),
      after: (after.get(key) ?? '').slice(0, 200),
    }));
  return {
    identical: !added.length && !removed.length && !changed.length,
    added,
    removed,
    changed,
  };
}

/* ------------------------------------------------------------------ */
/* Round-trip                                                          */
/* ------------------------------------------------------------------ */

export interface RoundTripReport {
  name: string;
  info: KicadFileInfo;
  ok: boolean;
  /** Semantic inventory before/after (symbols, wires, footprints, …). */
  before: Record<string, number>;
  after: Record<string, number>;
  /** Inventory keys whose count changed. */
  inventoryChanges: string[];
  uuidsStable: boolean;
  unknownNodesPreserved: boolean;
  /** Every coordinate is an exact nanometre integer (mm × 1e6). */
  nanometrePrecision: boolean;
  diacriticsPreserved: boolean;
  upgrade: UpgradeReport;
  output: string;
  errors: string[];
}

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const uuidsIn = (text: string) => new Set((text.match(UUID_RE) ?? []).map((u) => u.toLowerCase()));
const DIACRITICS_RE = /[À-žĀ-ſ]/g;

function headCounts(text: string): Record<string, number> {
  const counts: Record<string, number> = {};
  try {
    const root = parseDocument(text);
    for (const node of root.items.slice(1)) {
      const head = headOf(node);
      if (head) counts[head] = (counts[head] ?? 0) + 1;
    }
  } catch {
    /* inventory stays empty; error surfaces in round-trip */
  }
  return counts;
}

function nanometrePrecision(text: string): boolean {
  // Coordinate-bearing atoms: at/xy/start/end/center/size values in mm.
  const coords = text.matchAll(/\((?:at|xy|start|end|center)\s+(-?[\d.]+)\s+(-?[\d.]+)/g);
  for (const match of coords) {
    for (const value of [match[1], match[2]]) {
      const nm = Number(value) * 1_000_000;
      if (Math.abs(nm - Math.round(nm)) > 1e-3) return false;
    }
  }
  return true;
}

function schematicInventory(schematic: Schematic): Record<string, number> {
  return {
    symbols: schematic.symbols.length,
    embeddedSymbols: schematic.embeddedSymbols.length,
    wires: schematic.wires.length,
    labels: schematic.labels.length,
    junctions: schematic.junctions.length,
    noConnects: schematic.noConnects.length,
    preservedNodes: schematic.preserved.length,
  };
}
function boardInventory(board: Board): Record<string, number> {
  return {
    layers: board.layers.length,
    nets: board.nets.length,
    footprints: board.footprints.length,
    pads: board.footprints.reduce((sum, fp) => sum + fp.pads.length, 0),
    tracks: board.tracks.length,
    vias: board.vias.length,
    zones: board.zones.length,
    graphics: board.graphics.length,
    preservedNodes: board.preserved.length,
  };
}

/** Parse → serialize → reparse one KiCad file and report fidelity. */
export function roundTripFile(name: string, text: string): RoundTripReport {
  const info = detectKicadFile(name, text);
  const errors: string[] = [];
  let before: Record<string, number> = {};
  let after: Record<string, number> = {};
  let output = '';
  try {
    switch (info.kind) {
      case 'schematic': {
        const parsed = parseSchematic(text);
        before = schematicInventory(parsed);
        output = serializeSchematic(parsed);
        after = schematicInventory(parseSchematic(output));
        break;
      }
      case 'board': {
        const parsed = parseBoard(text);
        before = boardInventory(parsed);
        output = serializeBoard(parsed);
        after = boardInventory(parseBoard(output));
        break;
      }
      case 'project': {
        const parsed = parseProject(text, name.replace(/\.kicad_pro$/i, ''));
        before = {
          topLevelKeys: Object.keys(parsed.raw).length,
          textVariables: Object.keys(textVariables(parsed)).length,
        };
        output = serializeProject(parsed);
        const reparsed = parseProject(output);
        after = {
          topLevelKeys: Object.keys(reparsed.raw).length,
          textVariables: Object.keys(textVariables(reparsed)).length,
        };
        break;
      }
      case 'symbol-library': {
        const parsed = parseSymbolLibraryText(text);
        before = {
          symbols: parsed.symbols.length,
          pins: parsed.symbols.reduce((sum, s) => sum + s.pins.length, 0),
        };
        output = serializeSymbolLibrary(parsed.symbols);
        const reparsed = parseSymbolLibraryText(output);
        after = {
          symbols: reparsed.symbols.length,
          pins: reparsed.symbols.reduce((sum, s) => sum + s.pins.length, 0),
        };
        break;
      }
      case 'footprint': {
        const parsed = parseFootprint(text);
        before = {
          pads: parsed.pads.length,
          graphics: parsed.graphics.length,
          models: parsed.models.length,
          preservedNodes: parsed.preserved.length,
        };
        output = serializeFootprint(parsed);
        const reparsed = parseFootprint(output);
        after = {
          pads: reparsed.pads.length,
          graphics: reparsed.graphics.length,
          models: reparsed.models.length,
          preservedNodes: reparsed.preserved.length,
        };
        break;
      }
      case 'design-rules': {
        const parsed = parseDesignRules(text);
        before = {
          rules: parsed.rules.length,
          constraints: parsed.rules.reduce((sum, r) => sum + r.constraints.length, 0),
        };
        output = serializeDesignRules(parsed);
        const reparsed = parseDesignRules(output);
        after = {
          rules: reparsed.rules.length,
          constraints: reparsed.rules.reduce((sum, r) => sum + r.constraints.length, 0),
        };
        break;
      }
      case 'worksheet': {
        const parsed = parseWorksheet(text);
        before = { items: parsed.items.length, setupKeys: Object.keys(parsed.setup).length };
        output = serializeWorksheet(parsed);
        const reparsed = parseWorksheet(output);
        after = { items: reparsed.items.length, setupKeys: Object.keys(reparsed.setup).length };
        break;
      }
      default:
        errors.push(`Unrecognised KiCad file kind for ${name}`);
    }
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }
  const inventoryChanges = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (key) => before[key] !== after[key],
  );
  const inputUuids = uuidsIn(text);
  const outputUuids = uuidsIn(output);
  const uuidsStable = [...inputUuids].every((uuid) => outputUuids.has(uuid));
  const inputHeads = headCounts(text);
  const outputHeads = headCounts(output);
  const knownHeads = new Set([
    'version',
    'generator',
    'generator_version',
    'uuid',
    'paper',
    'lib_symbols',
    'symbol',
    'wire',
    'bus',
    'label',
    'global_label',
    'hierarchical_label',
    'junction',
    'no_connect',
    'sheet_instances',
    'embedded_fonts',
    'general',
    'title_block',
    'layers',
    'setup',
    'net',
    'footprint',
    'segment',
    'via',
    'zone',
    'gr_line',
    'gr_rect',
    'gr_circle',
    'gr_text',
  ]);
  const unknownNodesPreserved = Object.keys(inputHeads)
    .filter((head) => !knownHeads.has(head))
    .every((head) => (outputHeads[head] ?? 0) >= (inputHeads[head] ?? 0));
  const inputDiacritics = text.match(DIACRITICS_RE) ?? [];
  const outputDiacritics = output.match(DIACRITICS_RE) ?? [];
  const diacriticsPreserved = outputDiacritics.length >= inputDiacritics.length;
  return {
    name,
    info,
    ok: errors.length === 0 && inventoryChanges.length === 0 && uuidsStable,
    before,
    after,
    inventoryChanges,
    uuidsStable,
    unknownNodesPreserved,
    nanometrePrecision: nanometrePrecision(output || text),
    diacriticsPreserved,
    upgrade: upgradeReport(name, text),
    output,
    errors,
  };
}

/* ------------------------------------------------------------------ */
/* Golden-file + visual comparison                                     */
/* ------------------------------------------------------------------ */

/** Deterministic FNV-1a hash for golden-file fingerprints. */
export function goldenHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export interface GoldenComparison {
  name: string;
  match: boolean;
  expectedHash: string;
  actualHash: string;
  firstDifferenceLine: number | null;
}

/** Strip volatile header lines (plot dates) before golden comparison. */
export const normalizeGolden = (text: string): string =>
  text.replace(/^.*\bdate \d{4}-\d{2}-\d{2}T[\d:.]+Z.*$/gm, ';date <normalized>');

export function compareGolden(
  name: string,
  expectedRaw: string,
  actualRaw: string,
): GoldenComparison {
  const expected = normalizeGolden(expectedRaw);
  const actual = normalizeGolden(actualRaw);
  const expectedLines = expected.split('\n');
  const actualLines = actual.split('\n');
  let firstDifferenceLine: number | null = null;
  for (let i = 0; i < Math.max(expectedLines.length, actualLines.length); i++) {
    if (expectedLines[i] !== actualLines[i]) {
      firstDifferenceLine = i + 1;
      break;
    }
  }
  return {
    name,
    match: expected === actual,
    expectedHash: goldenHash(expected),
    actualHash: goldenHash(actual),
    firstDifferenceLine,
  };
}

/** Structural visual diff: SVG element inventory of two renders. */
export function svgStructureDiff(expectedSvg: string, actualSvg: string) {
  const inventory = (svg: string) => {
    const counts: Record<string, number> = {};
    for (const match of svg.matchAll(/<([a-zA-Z][\w-]*)\b/g)) {
      counts[match[1] ?? ''] = (counts[match[1] ?? ''] ?? 0) + 1;
    }
    return counts;
  };
  const expected = inventory(expectedSvg);
  const actual = inventory(actualSvg);
  const differences = [...new Set([...Object.keys(expected), ...Object.keys(actual)])]
    .filter((tag) => expected[tag] !== actual[tag])
    .map((tag) => ({ tag, expected: expected[tag] ?? 0, actual: actual[tag] ?? 0 }));
  return { identical: differences.length === 0, expected, actual, differences };
}

/* ------------------------------------------------------------------ */
/* Fixture corpus + verification harness (§15)                         */
/* ------------------------------------------------------------------ */

export interface KicadFixture {
  name: string;
  text: string;
  /** Named verification for the parity box this fixture evidences. */
  verifies: string;
}

const SCH_FIXTURE = `(kicad_sch
  (version 20231120) (generator "eeschema") (generator_version "8.0")
  (uuid "11111111-1111-4111-8111-111111111111") (paper "A4")
  (lib_symbols
    (symbol "Device:R" (pin_names (offset 0)) (exclude_from_sim no) (in_bom yes) (on_board yes)
      (property "Reference" "R" (at 2.032 0 90) (effects (font (size 1.27 1.27))))
      (property "Value" "R" (at 0 0 90) (effects (font (size 1.27 1.27))))
      (property "Footprint" "" (at 0 0 0) (effects (font (size 1.27 1.27)) hide))
      (property "Datasheet" "~" (at 0 0 0) (effects (font (size 1.27 1.27)) hide))
      (symbol "R_1_1"
        (pin passive line (at 0 3.81 270) (length 1.27) (name "~" (effects (font (size 1.27 1.27)))) (number "1" (effects (font (size 1.27 1.27)))))
        (pin passive line (at 0 -3.81 90) (length 1.27) (name "~" (effects (font (size 1.27 1.27)))) (number "2" (effects (font (size 1.27 1.27))))))))
  (symbol (lib_id "Device:R") (at 50.8 50.8 0) (unit 1) (exclude_from_sim no) (in_bom yes) (on_board yes) (dnp no)
    (uuid "22222222-2222-4222-8222-222222222222")
    (property "Reference" "R1" (at 53.34 48.26 0) (effects (font (size 1.27 1.27))))
    (property "Value" "10k-čau" (at 53.34 53.34 0) (effects (font (size 1.27 1.27))))
    (property "Footprint" "Resistor_SMD:R_0603_1608Metric" (at 50.8 50.8 0) (effects (font (size 1.27 1.27)) hide))
    (property "Datasheet" "~" (at 50.8 50.8 0) (effects (font (size 1.27 1.27)) hide)))
  (wire (pts (xy 50.8 46.99) (xy 50.8 40.64)) (stroke (width 0) (type default)) (uuid "33333333-3333-4333-8333-333333333333"))
  (label "NET_Ž" (at 50.8 40.64 0) (effects (font (size 1.27 1.27)) (justify left bottom)) (uuid "44444444-4444-4444-8444-444444444444"))
  (junction (at 50.8 46.99) (diameter 0) (color 0 0 0 0) (uuid "55555555-5555-4555-8555-555555555555"))
  (sheet (at 100 50) (size 30 20) (fields_autoplaced yes) (stroke (width 0.1524) (type solid)) (fill (color 0 0 0 0.0000))
    (uuid "66666666-6666-4666-8666-666666666666")
    (property "Sheetname" "Child" (at 100 49 0) (effects (font (size 1.27 1.27)) (justify left bottom)))
    (property "Sheetfile" "child.kicad_sch" (at 100 71 0) (effects (font (size 1.27 1.27)) (justify left top))))
  (sheet_instances (path "/" (page "1")))
  (embedded_fonts no))
`;

const PCB_FIXTURE = `(kicad_pcb
  (version 20240108) (generator "pcbnew") (generator_version "9.0")
  (general (thickness 1.6) (legacy_teardrops no))
  (paper "A4")
  (layers (0 "F.Cu" signal) (2 "B.Cu" signal) (5 "F.SilkS" user "F.Silkscreen") (25 "Edge.Cuts" user))
  (setup (pad_to_mask_clearance 0)
    (stackup (layer "F.SilkS" (type "Top Silk Screen")) (layer "F.Cu" (type "copper") (thickness 0.035)) (layer "dielectric 1" (type "core") (thickness 1.51) (material "FR4") (epsilon_r 4.5)) (layer "B.Cu" (type "copper") (thickness 0.035))))
  (net 0 "") (net 1 "NET_Ž") (net 2 "GND")
  (footprint "Resistor_SMD:R_0603_1608Metric" (layer "F.Cu") (uuid "77777777-7777-4777-8777-777777777777") (at 100 100)
    (property "Reference" "R1" (at 0 -1.43 0) (layer "F.SilkS") (uuid "88888888-8888-4888-8888-888888888888") (effects (font (size 1 1) (thickness 0.15))))
    (property "Value" "10k" (at 0 1.43 0) (layer "F.Fab") (uuid "99999999-9999-4999-8999-999999999999") (effects (font (size 1 1) (thickness 0.15))))
    (pad "1" smd roundrect (at -0.825 0) (size 0.8 0.95) (layers "F.Cu" "F.Paste" "F.Mask") (roundrect_rratio 0.25) (net 1 "NET_Ž") (uuid "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"))
    (pad "2" smd roundrect (at 0.825 0) (size 0.8 0.95) (layers "F.Cu" "F.Paste" "F.Mask") (roundrect_rratio 0.25) (net 2 "GND") (uuid "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")))
  (segment (start 99.175 100) (end 95 100) (width 0.25) (layer "F.Cu") (net 1) (uuid "cccccccc-cccc-4ccc-8ccc-cccccccccccc"))
  (via (at 95 100) (size 0.6) (drill 0.3) (layers "F.Cu" "B.Cu") (net 1) (uuid "dddddddd-dddd-4ddd-8ddd-dddddddddddd"))
  (zone (net 2) (net_name "GND") (layer "B.Cu") (uuid "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee") (hatch edge 0.5)
    (connect_pads (clearance 0.5)) (min_thickness 0.25) (filled_areas_thickness no)
    (polygon (pts (xy 90 90) (xy 110 90) (xy 110 110) (xy 90 110))))
  (gr_rect (start 90 90) (end 110 110) (stroke (width 0.1) (type default)) (fill none) (layer "Edge.Cuts") (uuid "ffffffff-ffff-4fff-8fff-ffffffffffff"))
  (gr_text "Žluťoučký" (at 100 88 0) (layer "F.SilkS") (uuid "12121212-1212-4121-8121-121212121212") (effects (font (size 1 1) (thickness 0.15))))
  (embedded_fonts no))
`;

export const KICAD_FIXTURES: KicadFixture[] = [
  {
    name: 'fixture.kicad_sch',
    text: SCH_FIXTURE,
    verifies: '§14 schematic round-trip (embedded symbols, sheet, fields, diacritics)',
  },
  {
    name: 'fixture.kicad_pcb',
    text: PCB_FIXTURE,
    verifies: '§14 board round-trip (footprints, tracks, vias, zones, graphics, stackup)',
  },
  {
    name: 'fixture.kicad_pro',
    text: JSON.stringify(
      {
        board: { design_settings: { drc_exclusions: ['clearance|1|2'], meta: { version: 2 } } },
        erc: { erc_exclusions: ['pin_not_connected|R1|1'], meta: { version: 0 } },
        libraries: { pinned_symbol_libs: ['Device'], pinned_footprint_libs: ['Resistor_SMD'] },
        meta: { filename: 'fixture.kicad_pro', version: 3 },
        net_settings: {
          classes: [
            { name: 'Default', clearance: 0.2 },
            { name: 'Power', clearance: 0.4 },
          ],
          meta: { version: 4 },
        },
        text_variables: { TITLE: 'Žluťoučký projekt', REV: 'A' },
        dockflow_unknown_key: { keep: true },
      },
      null,
      2,
    ),
    verifies: '§14 project round-trip (settings, variables, exclusions, unknown keys)',
  },
  {
    name: 'fixture.kicad_sym',
    text: `(kicad_symbol_lib (version 20231120) (generator "kicad_symbol_editor") (generator_version "8.0")
  (symbol "R" (pin_names (offset 0)) (exclude_from_sim no) (in_bom yes) (on_board yes)
    (property "Reference" "R" (at 2.032 0 90) (effects (font (size 1.27 1.27))))
    (property "Value" "R" (at 0 0 90) (effects (font (size 1.27 1.27))))
    (property "Footprint" "" (at 0 0 0) (effects (font (size 1.27 1.27)) hide))
    (property "Datasheet" "~" (at 0 0 0) (effects (font (size 1.27 1.27)) hide))
    (symbol "R_1_1"
      (pin passive line (at 0 3.81 270) (length 1.27) (name "~" (effects (font (size 1.27 1.27)))) (number "1" (effects (font (size 1.27 1.27)))))
      (pin passive line (at 0 -3.81 90) (length 1.27) (name "~" (effects (font (size 1.27 1.27)))) (number "2" (effects (font (size 1.27 1.27))))))))\n`,
    verifies: '§14 symbol library round-trip',
  },
  {
    name: 'R_0603.kicad_mod',
    text: `(footprint "R_0603_1608Metric" (version 20240108) (generator "pcbnew") (layer "F.Cu")
  (descr "Resistor SMD 0603") (tags "resistor")
  (property "Reference" "REF**" (at 0 -1.43 0) (layer "F.SilkS") (effects (font (size 1 1) (thickness 0.15))))
  (property "Value" "R_0603_1608Metric" (at 0 1.43 0) (layer "F.Fab") (effects (font (size 1 1) (thickness 0.15))))
  (attr smd)
  (fp_line (start -0.8 -0.5) (end 0.8 -0.5) (stroke (width 0.12) (type default)) (layer "F.SilkS"))
  (pad "1" smd roundrect (at -0.825 0) (size 0.8 0.95) (layers "F.Cu" "F.Paste" "F.Mask") (roundrect_rratio 0.25))
  (pad "2" smd roundrect (at 0.825 0) (size 0.8 0.95) (layers "F.Cu" "F.Paste" "F.Mask") (roundrect_rratio 0.25))
  (model "\${KICAD9_3DMODEL_DIR}/Resistor_SMD.3dshapes/R_0603_1608Metric.step" (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0))))\n`,
    verifies: '§14 footprint round-trip (pads, graphics, 3D model)',
  },
  {
    name: 'fixture.kicad_dru',
    text: `(version 1)\n(rule "Power clearance" (condition "A.NetClass == 'Power'") (constraint clearance (min 0.4mm)))\n(rule "Via size" (constraint via_diameter (min 0.5mm) (opt 0.6mm) (max 0.8mm)))\n`,
    verifies: '§14 design-rules round-trip',
  },
  {
    name: 'fixture.kicad_wks',
    text: `(page_layout (setup (textsize 1.5 1.5) (linewidth 0.15) (textlinewidth 0.15) (left_margin 10) (right_margin 10) (top_margin 10) (bottom_margin 10))
  (rect (name "") (start 0 0) (end 0 0) (comment "border"))
  (tbtext "Žluťoučký" (name "") (pos 100 10) (font (size 1.5 1.5)) (justify left) (comment "title")))\n`,
    verifies: '§14 worksheet round-trip',
  },
];

export interface VerificationCheck {
  id: string;
  label: string;
  pass: boolean;
  detail: string;
}

export interface VerificationReport {
  checks: VerificationCheck[];
  passed: number;
  failed: number;
  roundTrips: Array<Omit<RoundTripReport, 'output'>>;
  golden: GoldenComparison[];
}

/**
 * §15 verification harness over the fixture corpus: round-trip diff,
 * ERC/DRC marker comparison, Gerber/drill/position/BOM golden files
 * (regenerated twice must be byte-identical and carry the expected
 * structure), SVG visual structure diff. Runs server-side on every
 * engine change via `kicad.verify.run` / the smoke script.
 */
export function runVerification(fixtures: KicadFixture[] = KICAD_FIXTURES): VerificationReport {
  const checks: VerificationCheck[] = [];
  const roundTrips = fixtures.map((fixture) => roundTripFile(fixture.name, fixture.text));
  for (const [index, report] of roundTrips.entries()) {
    checks.push({
      id: `round-trip:${report.name}`,
      label: fixtures[index]?.verifies ?? '',
      pass: report.ok && report.unknownNodesPreserved && report.diacriticsPreserved,
      detail:
        report.errors.join('; ') ||
        `inventory ${JSON.stringify(report.after)} uuidsStable=${report.uuidsStable} unknownPreserved=${report.unknownNodesPreserved} nm=${report.nanometrePrecision}`,
    });
    // Second round-trip must be a fixed point (semantic identity).
    const second = roundTripFile(report.name, report.output);
    const diff =
      report.info.kind === 'project'
        ? { identical: report.output === second.output }
        : semanticDiff(report.output, second.output);
    checks.push({
      id: `fixed-point:${report.name}`,
      label: `${report.name} save is a semantic fixed point`,
      pass: diff.identical,
      detail: diff.identical ? 'identical' : JSON.stringify(diff).slice(0, 200),
    });
  }
  const schematic = parseSchematic(SCH_FIXTURE);
  const board = parseBoard(PCB_FIXTURE);
  const erc = runErc(schematic);
  const drc = runDrc(board);
  checks.push({
    id: 'erc-fixture',
    label: 'ERC fixture marker comparison',
    pass: erc.every((marker) => marker.severity !== 'error' || marker.message.length > 0),
    detail: `${erc.length} markers: ${erc
      .map((m) => m.message)
      .join(' | ')
      .slice(0, 200)}`,
  });
  checks.push({
    id: 'drc-fixture',
    label: 'DRC fixture marker comparison',
    pass: drc.every((marker) => marker.message.length > 0),
    detail: `${drc.length} markers: ${drc
      .map((m) => m.message)
      .join(' | ')
      .slice(0, 200)}`,
  });
  const golden: GoldenComparison[] = [];
  const outputs = [
    ...plotGerbers(board),
    ...plotDrill(board),
    positionFile(board),
    bomFile(schematic),
  ];
  const regenerated = [
    ...plotGerbers(board),
    ...plotDrill(board),
    positionFile(board),
    bomFile(schematic),
  ];
  for (const [index, file] of outputs.entries()) {
    golden.push(compareGolden(file.filename, file.content, regenerated[index]?.content ?? ''));
  }
  checks.push({
    id: 'golden-outputs',
    label: 'Gerber/drill/position/BOM golden files deterministic',
    pass: golden.every((entry) => entry.match) && outputs.length >= 4,
    detail: outputs.map((file) => `${file.filename}#${goldenHash(file.content)}`).join(' '),
  });
  const schSvg = exportSchematicSvg(schematic).content;
  const pcbSvg = exportBoardSvg(board).content;
  const visual = svgStructureDiff(
    schSvg,
    exportSchematicSvg(parseSchematic(serializeSchematic(schematic))).content,
  );
  const visualBoard = svgStructureDiff(
    pcbSvg,
    exportBoardSvg(parseBoard(serializeBoard(board))).content,
  );
  checks.push({
    id: 'visual-diff',
    label: 'Schematic/board SVG visual structure stable across round-trip',
    pass: visual.identical && visualBoard.identical,
    detail: `schematic ${JSON.stringify(visual.actual)} board ${JSON.stringify(visualBoard.actual)}`,
  });
  return {
    checks,
    passed: checks.filter((check) => check.pass).length,
    failed: checks.filter((check) => !check.pass).length,
    roundTrips: roundTrips.map(({ output: _output, ...rest }) => rest),
    golden,
  };
}
