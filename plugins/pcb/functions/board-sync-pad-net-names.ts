import { compileNets, type Schematic } from './schematic';

export function padNetNames(schematic: Schematic): Map<string, string> {
  const map = new Map<string, string>();
  for (const net of compileNets(schematic))
    for (const pin of net.pins) map.set(`${pin.reference}.${pin.pin}`, net.name);
  return map;
}
