import { rmSync } from 'node:fs';
import type { PitrPrunePlan } from './pitr-core';

export function executePitrPrune(plan: PitrPrunePlan): { removed: number } {
  let removed = 0;
  for (const dir of plan.removeBaseBackups) {
    rmSync(dir, { recursive: true, force: true });
    rmSync(`${dir}.manifest.json`, { force: true });
    removed += 1;
  }
  for (const file of plan.removeWalFiles) {
    rmSync(file, { force: true });
    removed += 1;
  }
  return { removed };
}
