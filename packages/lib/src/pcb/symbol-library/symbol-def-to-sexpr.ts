import { atom } from '@dockflow/lib/pcb/atom';
import { formatNumber } from '@dockflow/lib/pcb/format-number';
import { list } from '@dockflow/lib/pcb/list';
import type { SList } from '@dockflow/lib/pcb/sexpr';
import { str } from '@dockflow/lib/pcb/str';
import { graphicToSexpr } from '@dockflow/lib/pcb/symbol-library/graphic-to-sexpr';
import type { SymbolDef, SymbolPin } from '@dockflow/lib/pcb/symbol-library/symbol-library-types';
import { symbolUnitCount } from '@dockflow/lib/pcb/symbol-library/symbol-unit-count';

/** Serialise a symbol definition as KiCad writes it in lib_symbols/.kicad_sym. */
export function symbolDefToSexpr(def: SymbolDef): SList {
  const property = (key: string, value: string, y: number) =>
    list(
      atom('property'),
      str(key),
      str(value),
      list(atom('at'), atom(0), atom(formatNumber(y)), atom(0)),
      list(atom('effects'), list(atom('font'), list(atom('size'), atom('1.27'), atom('1.27')))),
    );
  const pinToSexpr = (pin: SymbolPin) =>
    list(
      atom('pin'),
      atom(pin.electricalType),
      atom(pin.graphicStyle ?? 'line'),
      list(atom('at'), atom(formatNumber(pin.x)), atom(formatNumber(pin.y)), atom(pin.angle)),
      list(atom('length'), atom(formatNumber(pin.length))),
      ...(pin.hidden ? [atom('hide')] : []),
      list(
        atom('name'),
        str(pin.name),
        list(atom('effects'), list(atom('font'), list(atom('size'), atom('1.27'), atom('1.27')))),
      ),
      list(
        atom('number'),
        str(pin.number),
        list(atom('effects'), list(atom('font'), list(atom('size'), atom('1.27'), atom('1.27')))),
      ),
      ...(pin.alternates ?? []).map((alternate) =>
        list(atom('alternate'), str(alternate), atom(pin.electricalType), atom('line')),
      ),
    );
  // Group pins/graphics into `Name_<unit>_<bodyStyle>` sub-symbols; a plain
  // single-unit symbol keeps the historical `_1_1` (common unit 0 becomes 1
  // only when nothing is unit-specific, matching KiCad's own writing).
  const unitCount = symbolUnitCount(def);
  const groups = new Map<string, { unit: number; bodyStyle: 1 | 2; items: SList[] }>();
  const groupFor = (unit: number, bodyStyle: 1 | 2) => {
    const key = `${unit}_${bodyStyle}`;
    let group = groups.get(key);
    if (!group) {
      group = { unit, bodyStyle, items: [] };
      groups.set(key, group);
    }
    return group;
  };
  for (const graphic of def.graphics) {
    const unit = unitCount > 1 ? (graphic.unit ?? 0) : 1;
    groupFor(unit, graphic.bodyStyle ?? 1).items.push(graphicToSexpr(graphic));
  }
  for (const pin of def.pins) {
    const unit = unitCount > 1 ? (pin.unit ?? 0) : 1;
    groupFor(unit, pin.bodyStyle ?? 1).items.push(pinToSexpr(pin));
  }
  if (groups.size === 0) groupFor(1, 1);
  const units = [...groups.values()]
    .sort((a, b) => a.unit - b.unit || a.bodyStyle - b.bodyStyle)
    .map((group) =>
      list(atom('symbol'), str(`${def.name}_${group.unit}_${group.bodyStyle}`), ...group.items),
    );
  return list(
    atom('symbol'),
    str(def.libId),
    property('Reference', def.referencePrefix, 5.08),
    property('Value', def.name, -5.08),
    property('Footprint', def.footprint, -7.62),
    property('Datasheet', def.datasheet ?? '~', -10.16),
    property('Description', def.description, -12.7),
    ...(def.keywords ? [property('ki_keywords', def.keywords, -15.24)] : []),
    ...(def.footprintFilters?.length
      ? [property('ki_fp_filters', def.footprintFilters.join(' '), -17.78)]
      : []),
    ...units,
  );
}
