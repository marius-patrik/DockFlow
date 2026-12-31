import { EAGLE_PIN_LENGTH, EAGLE_PIN_TYPE, type XmlNode } from '@dockflow/lib/pcb/eagle-import';
import { kid } from '@dockflow/lib/pcb/eagle-import-kid';
import { kids } from '@dockflow/lib/pcb/eagle-import-kids';
import { num } from '@dockflow/lib/pcb/eagle-import-num';
import type { ConversionReport } from '@dockflow/lib/pcb/import-export';
import { parseEagleRot } from '@dockflow/lib/pcb/parse-eagle-rot';
import type { SymbolDef, SymbolGraphic } from '@dockflow/lib/pcb/symbol-library';

export function eagleSymbolDef(
  library: string,
  symbol: XmlNode,
  report: ConversionReport,
): SymbolDef {
  const graphics: SymbolGraphic[] = [];
  for (const wire of kids(symbol, 'wire')) {
    graphics.push({
      type: 'line',
      points: [
        [num(wire, 'x1'), num(wire, 'y1')],
        [num(wire, 'x2'), num(wire, 'y2')],
      ],
    });
    if (num(wire, 'curve')) report.approximated.push(`curved wire in ${symbol.attrs.name} → line`);
  }
  for (const rect of kids(symbol, 'rectangle')) {
    graphics.push({
      type: 'rectangle',
      x1: num(rect, 'x1'),
      y1: num(rect, 'y1'),
      x2: num(rect, 'x2'),
      y2: num(rect, 'y2'),
    });
  }
  for (const circle of kids(symbol, 'circle')) {
    graphics.push({
      type: 'circle',
      x: num(circle, 'x'),
      y: num(circle, 'y'),
      radius: num(circle, 'radius'),
    });
  }
  for (const text of kids(symbol, 'text')) {
    if (text.text.trim().startsWith('>')) continue; // >NAME/>VALUE placeholders
    graphics.push({
      type: 'text',
      x: num(text, 'x'),
      y: num(text, 'y'),
      text: text.text.trim(),
      size: num(text, 'size', 1.778),
    });
  }
  const pins = kids(symbol, 'pin').map((pin) => {
    const { angle } = parseEagleRot(pin.attrs.rot);
    return {
      number: pin.attrs.name ?? '',
      name: pin.attrs.name ?? '',
      x: num(pin, 'x'),
      y: num(pin, 'y'),
      angle,
      length: EAGLE_PIN_LENGTH[pin.attrs.length ?? 'middle'] ?? 5.08,
      electricalType: EAGLE_PIN_TYPE[pin.attrs.direction ?? 'pas'] ?? 'passive',
    };
  });
  return {
    libId: `${library}:${symbol.attrs.name ?? 'SYM'}`,
    name: symbol.attrs.name ?? 'SYM',
    referencePrefix: 'U',
    description: kid(symbol, 'description')?.text.trim() ?? '',
    keywords: '',
    footprint: '',
    pins,
    graphics,
  };
}
