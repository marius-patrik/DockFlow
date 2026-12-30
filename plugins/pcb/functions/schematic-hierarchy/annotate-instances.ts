import type { Schematic } from '../schematic';
import { clone } from './clone';
import { flatten } from './flatten';

/**
 * Per-instance annotation: reused subsheets get independent references
 * per instance path, first-free numbering, existing assignments kept.
 */
export function annotateInstances(root: Schematic): Schematic {
  const next = clone(root);
  const flat = flatten(next);
  const used = new Set<string>();
  for (const entry of flat) {
    for (const symbol of entry.sheet.symbols) {
      const existing = symbol.instanceRefs?.[entry.path];
      if (existing) used.add(existing);
      else if (entry.path === '/') used.add(symbol.reference);
    }
  }
  for (const entry of flat) {
    if (entry.path === '/') continue;
    for (const symbol of entry.sheet.symbols) {
      if (symbol.reference.startsWith('#')) continue;
      symbol.instanceRefs = symbol.instanceRefs ?? {};
      if (symbol.instanceRefs[entry.path]) continue;
      const prefix = symbol.reference.replace(/\d+$/, '') || 'U';
      let index = 1;
      while (used.has(`${prefix}${index}`)) index++;
      const reference = `${prefix}${index}`;
      symbol.instanceRefs[entry.path] = reference;
      used.add(reference);
    }
  }
  return next;
}
