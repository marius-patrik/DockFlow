import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { inventoryClientFiles } from './inventory-client-files';
import type { PackageInventory } from './package-inventory';

function walk(dir: string, prefix: string, out: string[]): void {
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    const relative = prefix === '' ? entry : `${prefix}/${entry}`;
    if (statSync(full).isDirectory()) walk(full, relative, out);
    else out.push(relative);
  }
}

export function inventoryClientTree(root: string): PackageInventory {
  const paths: string[] = [];
  walk(join(root, 'packages', 'client', 'src'), '', paths);
  return inventoryClientFiles(paths);
}
