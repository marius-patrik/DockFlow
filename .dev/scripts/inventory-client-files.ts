import { classifyClientFile } from './classify-client-file';
import type { PackageInventory } from './package-inventory';

export function inventoryClientFiles(relativePaths: string[]): PackageInventory {
  const counts: Record<string, number> = {};
  const unmapped: string[] = [];
  for (const path of relativePaths) {
    const target = classifyClientFile(path);
    counts[target] = (counts[target] ?? 0) + 1;
    if (target === 'unmapped') unmapped.push(path);
  }
  return { total: relativePaths.length, counts, unmapped };
}
