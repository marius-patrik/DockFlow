import { atom } from '../atom';
import { childList } from '../child-list';
import { childLists } from '../child-lists';
import { headOf } from '../head-of';
import { list } from '../list';
import { parseSexpr } from '../parse-sexpr';
import { scalarAt } from '../scalar-at';
import { GRAPHIC_HEADS, parseGraphic, parsePageSetup } from '../schematic-graphics';
import { parseSymbolDef } from '../symbol-library';
import { defaultErcSettings } from './default-erc-settings';
import { emptySchematic } from './empty-schematic';
import { newUuid } from './new-uuid';
import { parseLabel } from './parse-label';
import { parsePlacedSymbol } from './parse-placed-symbol';
import { parseSheet } from './parse-sheet';
import { parseWire } from './parse-wire';
import { type ErcSettings, KNOWN_HEADS, type Schematic } from './schematic-types';

export function parseSchematic(text: string): Schematic {
  const root = parseSexpr(text);
  if (headOf(root) !== 'kicad_sch') throw new Error('Not a KiCad schematic (.kicad_sch)');
  const schematic = emptySchematic();
  const uuidNode = childList(root, 'uuid');
  if (uuidNode) schematic.uuid = scalarAt(uuidNode, 1) ?? schematic.uuid;
  schematic.pageSetup = parsePageSetup(root);
  schematic.paper = schematic.pageSetup.paper;
  const libSymbols = childList(root, 'lib_symbols');
  if (libSymbols) {
    schematic.embeddedSymbols = childLists(libSymbols, 'symbol').map(parseSymbolDef);
  }
  for (const node of root.items.slice(1)) {
    const head = headOf(node);
    if (!head || !KNOWN_HEADS.has(head)) {
      schematic.preserved.push(node);
      continue;
    }
    if (node.kind !== 'list') continue;
    if (head === 'symbol') schematic.symbols.push(parsePlacedSymbol(node));
    else if (head === 'wire' || head === 'bus') schematic.wires.push(parseWire(node, head));
    else if (head === 'bus_entry') {
      const at = childList(node, 'at');
      const size = childList(node, 'size');
      schematic.busEntries.push({
        uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
        x: Number(at && scalarAt(at, 1)) || 0,
        y: Number(at && scalarAt(at, 2)) || 0,
        dx: Number(size && scalarAt(size, 1)) || 2.54,
        dy: Number(size && scalarAt(size, 2)) || 2.54,
      });
    } else if (head === 'bus_alias') {
      const members = childList(node, 'members');
      schematic.busAliases.push({
        name: scalarAt(node, 1) ?? '',
        members: members
          ? members.items.slice(1).map((item) => scalarAt(list(atom('x'), item), 1) ?? '')
          : [],
      });
    } else if (head === 'dockflow_erc_settings') {
      try {
        const parsed = JSON.parse(scalarAt(node, 1) ?? '{}') as Partial<ErcSettings>;
        schematic.ercSettings = {
          severities: parsed.severities ?? {},
          exclusions: Array.isArray(parsed.exclusions) ? parsed.exclusions : [],
          pinConflicts: parsed.pinConflicts ?? {},
          gridMm: typeof parsed.gridMm === 'number' ? parsed.gridMm : 1.27,
        };
      } catch {
        schematic.ercSettings = defaultErcSettings();
      }
    } else if (GRAPHIC_HEADS.has(head)) {
      const graphic = parseGraphic(node, newUuid());
      if (graphic) schematic.graphics.push(graphic);
    } else if (head === 'sheet') {
      schematic.sheets.push(parseSheet(node));
    } else if (
      head === 'label' ||
      head === 'global_label' ||
      head === 'hierarchical_label' ||
      head === 'netclass_flag'
    ) {
      schematic.labels.push(parseLabel(node, head));
    } else if (head === 'junction' || head === 'no_connect') {
      const at = childList(node, 'at');
      const entry = {
        uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
        x: Number(at && scalarAt(at, 1)) || 0,
        y: Number(at && scalarAt(at, 2)) || 0,
      };
      (head === 'junction' ? schematic.junctions : schematic.noConnects).push(entry);
    }
  }
  return schematic;
}
