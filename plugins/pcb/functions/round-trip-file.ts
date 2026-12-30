import { type Board, parseBoard, serializeBoard } from './board';
import { detectKicadFile } from './detect-kicad-file';
import { headOf } from './head-of';
import { parseFootprint, serializeFootprint } from './library-files';
import { parseDesignRules } from './parse-design-rules';
import { parseProject } from './parse-project';
import { parseSymbolLibraryText } from './parse-symbol-library-text';
import { parseWorksheet } from './parse-worksheet';
import { DIACRITICS_RE, type RoundTripReport, UUID_RE } from './round-trip';
import { parseDocument } from './round-trip-parse-document';
import { parseSchematic, type Schematic, serializeSchematic } from './schematic';
import { serializeDesignRules } from './serialize-design-rules';
import { serializeProject } from './serialize-project';
import { serializeSymbolLibrary } from './serialize-symbol-library';
import { serializeWorksheet } from './serialize-worksheet';
import { textVariables } from './text-variables';
import { upgradeReport } from './upgrade-report';

const uuidsIn = (text: string) => new Set((text.match(UUID_RE) ?? []).map((u) => u.toLowerCase()));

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
