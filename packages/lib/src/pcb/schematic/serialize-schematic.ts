import { atom } from '@dockflow/lib/pcb/atom';
import { formatNumber } from '@dockflow/lib/pcb/format-number';
import { list } from '@dockflow/lib/pcb/list';
import { colorNode } from '@dockflow/lib/pcb/schematic/color-node';
import { defaultErcSettings } from '@dockflow/lib/pcb/schematic/default-erc-settings';
import type { Schematic } from '@dockflow/lib/pcb/schematic/schematic-types';
import { symbolDefFor } from '@dockflow/lib/pcb/schematic/symbol-def-for';
import { graphicToSexpr, pageSetupToSexpr } from '@dockflow/lib/pcb/schematic-graphics';
import { serializeSexpr } from '@dockflow/lib/pcb/serialize-sexpr';
import { str } from '@dockflow/lib/pcb/str';
import { type SymbolDef, symbolDefToSexpr } from '@dockflow/lib/pcb/symbol-library';

export function serializeSchematic(schematic: Schematic): string {
  const usedLibIds = new Set(schematic.symbols.map((symbol) => symbol.libId));
  const embedded = [...usedLibIds]
    .map((libId) => symbolDefFor(schematic, libId))
    .filter((def): def is SymbolDef => Boolean(def));
  const property = (key: string, value: string, x: number, y: number, visible = true) =>
    list(
      atom('property'),
      str(key),
      str(value),
      list(atom('at'), atom(formatNumber(x)), atom(formatNumber(y)), atom(0)),
      list(
        atom('effects'),
        list(atom('font'), list(atom('size'), atom('1.27'), atom('1.27'))),
        ...(visible ? [] : [list(atom('hide'), atom('yes'))]),
      ),
    );
  const root = list(
    atom('kicad_sch'),
    list(atom('version'), atom(20231120)),
    list(atom('generator'), str('dockflow')),
    list(atom('generator_version'), str('9.0')),
    list(atom('uuid'), str(schematic.uuid)),
    ...pageSetupToSexpr({ ...schematic.pageSetup, paper: schematic.paper }),
    ...(JSON.stringify(schematic.ercSettings) !== JSON.stringify(defaultErcSettings())
      ? [list(atom('dockflow_erc_settings'), str(JSON.stringify(schematic.ercSettings)))]
      : []),
    list(atom('lib_symbols'), ...embedded.map(symbolDefToSexpr)),
    ...schematic.symbols.map((placed) =>
      list(
        atom('symbol'),
        list(atom('lib_id'), str(placed.libId)),
        list(
          atom('at'),
          atom(formatNumber(placed.x)),
          atom(formatNumber(placed.y)),
          atom(placed.angle),
        ),
        ...(placed.mirror ? [list(atom('mirror'), atom(placed.mirror))] : []),
        list(atom('unit'), atom(placed.unit ?? 1)),
        list(atom('convert'), atom(placed.bodyStyle ?? 1)),
        list(atom('exclude_from_sim'), atom(placed.excludeFromSim ? 'yes' : 'no')),
        list(atom('in_bom'), atom(placed.inBom === false ? 'no' : 'yes')),
        list(atom('on_board'), atom(placed.onBoard === false ? 'no' : 'yes')),
        list(atom('dnp'), atom(placed.dnp ? 'yes' : 'no')),
        list(atom('uuid'), str(placed.uuid)),
        ...(placed.pinSwaps && Object.keys(placed.pinSwaps).length
          ? [
              list(
                atom('dockflow_pin_swaps'),
                str(
                  Object.entries(placed.pinSwaps)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([from, to]) => `${from}=${to}`)
                    .join(','),
                ),
              ),
            ]
          : []),
        property('Reference', placed.reference, placed.x + 2.54, placed.y - 2.54),
        property('Value', placed.value, placed.x + 2.54, placed.y + 2.54),
        property('Footprint', placed.footprint, placed.x, placed.y, false),
        property('Datasheet', placed.datasheet ?? '~', placed.x, placed.y, false),
        ...(placed.fields ?? []).map((field) =>
          property(field.name, field.value, placed.x, placed.y, field.visible),
        ),
        list(
          atom('instances'),
          list(
            atom('project'),
            str('dockflow'),
            list(
              atom('path'),
              str(`/${schematic.uuid}`),
              list(atom('reference'), str(placed.reference)),
              list(atom('unit'), atom(placed.unit ?? 1)),
              list(atom('convert'), atom(placed.bodyStyle ?? 1)),
            ),
          ),
        ),
      ),
    ),
    ...schematic.busAliases.map((alias) =>
      list(atom('bus_alias'), str(alias.name), list(atom('members'), ...alias.members.map(str))),
    ),
    ...schematic.wires.map((wire) =>
      list(
        atom(wire.kind === 'bus' ? 'bus' : 'wire'),
        list(
          atom('pts'),
          ...wire.points.map(([x, y]) =>
            list(atom('xy'), atom(formatNumber(x)), atom(formatNumber(y))),
          ),
        ),
        list(
          atom('stroke'),
          list(atom('width'), atom(formatNumber(wire.width ?? 0))),
          list(atom('type'), atom('default')),
          ...(wire.color ? [colorNode(wire.color)] : []),
        ),
        list(atom('uuid'), str(wire.uuid)),
      ),
    ),
    ...schematic.busEntries.map((entry) =>
      list(
        atom('bus_entry'),
        list(atom('at'), atom(formatNumber(entry.x)), atom(formatNumber(entry.y))),
        list(atom('size'), atom(formatNumber(entry.dx)), atom(formatNumber(entry.dy))),
        list(atom('stroke'), list(atom('width'), atom(0)), list(atom('type'), atom('default'))),
        list(atom('uuid'), str(entry.uuid)),
      ),
    ),
    ...schematic.junctions.map((junction) =>
      list(
        atom('junction'),
        list(atom('at'), atom(formatNumber(junction.x)), atom(formatNumber(junction.y))),
        list(atom('diameter'), atom(0)),
        list(atom('color'), atom(0), atom(0), atom(0), atom(0)),
        list(atom('uuid'), str(junction.uuid)),
      ),
    ),
    ...schematic.noConnects.map((nc) =>
      list(
        atom('no_connect'),
        list(atom('at'), atom(formatNumber(nc.x)), atom(formatNumber(nc.y))),
        list(atom('uuid'), str(nc.uuid)),
      ),
    ),
    ...schematic.labels.map((label) =>
      list(
        atom(label.kind),
        str(label.kind === 'netclass_flag' ? (label.netClass ?? label.text) : label.text),
        ...(label.kind === 'netclass_flag'
          ? [list(atom('length'), atom('2.54')), list(atom('shape'), atom('round'))]
          : []),
        ...(label.shape ? [list(atom('shape'), atom(label.shape))] : []),
        list(
          atom('at'),
          atom(formatNumber(label.x)),
          atom(formatNumber(label.y)),
          atom(label.angle ?? 0),
        ),
        list(
          atom('effects'),
          list(
            atom('font'),
            list(
              atom('size'),
              atom(formatNumber(label.fontSize ?? 1.27)),
              atom(formatNumber(label.fontSize ?? 1.27)),
            ),
            ...(label.bold ? [list(atom('bold'), atom('yes'))] : []),
            ...(label.italic ? [list(atom('italic'), atom('yes'))] : []),
            ...(label.color ? [colorNode(label.color)] : []),
          ),
          list(atom('justify'), atom(label.justify ?? 'left'), atom('bottom')),
        ),
        list(atom('uuid'), str(label.uuid)),
        ...(label.kind === 'netclass_flag'
          ? [
              property('Netclass', label.netClass ?? label.text, label.x, label.y),
              ...(
                [
                  ['Clearance', label.ruleParams?.clearance],
                  ['Track_width', label.ruleParams?.trackWidth],
                  ['Via_diameter', label.ruleParams?.viaDiameter],
                  ['Via_drill', label.ruleParams?.viaDrill],
                  ['Diff_pair_width', label.ruleParams?.diffPairWidth],
                  ['Diff_pair_gap', label.ruleParams?.diffPairGap],
                ] as Array<[string, number | undefined]>
              )
                .filter((entry): entry is [string, number] => entry[1] !== undefined)
                .map(([key, value]) => property(key, `${formatNumber(value)}mm`, label.x, label.y)),
              ...(label.ruleParams?.priority !== undefined
                ? [property('Priority', String(label.ruleParams.priority), label.x, label.y)]
                : []),
            ]
          : []),
      ),
    ),
    ...schematic.sheets.map((sheet) =>
      list(
        atom('sheet'),
        list(atom('at'), atom(formatNumber(sheet.x)), atom(formatNumber(sheet.y))),
        list(atom('size'), atom(formatNumber(sheet.width)), atom(formatNumber(sheet.height))),
        list(atom('exclude_from_sim'), atom('no')),
        list(atom('in_bom'), atom('yes')),
        list(atom('on_board'), atom('yes')),
        list(atom('dnp'), atom('no')),
        list(atom('fields_autoplaced'), atom('yes')),
        list(
          atom('stroke'),
          list(atom('width'), atom('0.1524')),
          list(atom('type'), atom('solid')),
          list(atom('color'), atom(0), atom(0), atom(0), atom(0)),
        ),
        list(atom('fill'), list(atom('color'), atom(0), atom(0), atom(0), atom(0))),
        list(atom('uuid'), str(sheet.uuid)),
        property('Sheetname', sheet.name, sheet.x, sheet.y - 1.27),
        property('Sheetfile', sheet.file, sheet.x, sheet.y + sheet.height + 1.27),
        ...(sheet.fields ?? []).map((field) =>
          property(field.name, field.value, sheet.x, sheet.y, field.visible),
        ),
        ...sheet.pins.map((pin) =>
          list(
            atom('pin'),
            str(pin.name),
            atom(pin.shape),
            list(atom('at'), atom(formatNumber(pin.x)), atom(formatNumber(pin.y)), atom(180)),
            list(
              atom('effects'),
              list(atom('font'), list(atom('size'), atom('1.27'), atom('1.27'))),
              list(atom('justify'), atom('right')),
            ),
            list(atom('uuid'), str(pin.uuid)),
          ),
        ),
        list(
          atom('instances'),
          list(
            atom('project'),
            str('dockflow'),
            list(
              atom('path'),
              str(`/${schematic.uuid}`),
              list(atom('page'), str(sheet.page ?? '2')),
            ),
          ),
        ),
      ),
    ),
    ...schematic.graphics.map(graphicToSexpr),
    ...schematic.preserved,
    list(atom('sheet_instances'), list(atom('path'), str('/'), list(atom('page'), str('1')))),
    list(atom('embedded_fonts'), atom('no')),
  );
  return `${serializeSexpr(root)}\n`;
}
