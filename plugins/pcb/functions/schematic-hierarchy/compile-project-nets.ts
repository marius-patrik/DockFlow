import { compileNets, type Schematic } from '../schematic';
import { flatten } from './flatten';
import type { ProjectNet } from './hierarchy-types';
import { instanceReference } from './instance-reference';

/**
 * Project-wide connectivity: hierarchical labels join the parent net on
 * the matching sheet pin, globals join everywhere, locals stay scoped.
 */
export function compileProjectNets(root: Schematic): ProjectNet[] {
  const flat = flatten(root);
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    if (!parent.has(id)) parent.set(id, id);
    let rootId = id;
    while (parent.get(rootId) !== rootId) rootId = parent.get(rootId) as string;
    parent.set(id, rootId);
    return rootId;
  };
  const union = (a: string, b: string) => parent.set(find(a), find(b));
  const nets = new Map<string, ProjectNet>();
  const netFor = (id: string): ProjectNet => {
    const rootId = find(id);
    let net = nets.get(rootId);
    if (!net) {
      net = { name: '', pins: [], labels: [] };
      nets.set(rootId, net);
    }
    return net;
  };
  // Per-sheet nets first (geometry + labels + sheet pins via compileNets
  // naming), keyed path+name, then join across the hierarchy.
  const sheetNetId = (path: string, name: string) => `${path}\0${name}`;
  for (const entry of flat) {
    for (const net of compileNets(entry.sheet)) {
      const id = sheetNetId(entry.path, net.name);
      const target = netFor(id);
      target.name = net.name;
      for (const pin of net.pins) {
        const symbol = entry.sheet.symbols.find(
          (candidate) => candidate.reference === pin.reference,
        );
        target.pins.push({
          reference: symbol ? instanceReference(symbol, entry.path) : pin.reference,
          pin: pin.pin,
          path: entry.path,
          sheet: entry.name,
        });
      }
      for (const label of entry.sheet.labels) {
        if (net.labels.includes(label.text)) {
          target.labels.push({
            text: label.text,
            kind: label.kind,
            path: entry.path,
            sheet: entry.name,
          });
        }
      }
    }
  }
  // Global labels + power nets join by name across sheets.
  const globalIds = new Map<string, string>();
  for (const entry of flat) {
    for (const label of entry.sheet.labels) {
      if (label.kind !== 'global_label') continue;
      const id = sheetNetId(entry.path, label.text);
      const existing = globalIds.get(label.text);
      if (existing) union(id, existing);
      else globalIds.set(label.text, id);
    }
    for (const symbol of entry.sheet.symbols) {
      if (!symbol.libId.startsWith('power:') || symbol.libId === 'power:PWR_FLAG') continue;
      const name = symbol.value || symbol.libId.slice(6);
      const id = sheetNetId(entry.path, name);
      const existing = globalIds.get(name);
      if (existing) union(id, existing);
      else globalIds.set(name, id);
    }
  }
  // Hierarchical label ↔ sheet pin.
  for (const entry of flat) {
    if (!entry.instance || entry.parentPath === null) continue;
    for (const pin of entry.instance.pins) {
      union(sheetNetId(entry.parentPath, pin.name), sheetNetId(entry.path, pin.name));
    }
  }
  const folded = new Map<string, ProjectNet>();
  for (const [id, net] of nets) {
    const rootId = find(id);
    const target = folded.get(rootId) ?? { name: net.name, pins: [], labels: [] };
    target.pins.push(...net.pins);
    target.labels.push(...net.labels);
    if (!target.name) target.name = net.name;
    folded.set(rootId, target);
  }
  return [...folded.values()]
    .filter((net) => net.pins.length || net.labels.length)
    .sort((a, b) => a.name.localeCompare(b.name));
}
