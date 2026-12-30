import path from 'node:path';
import { extractImports } from './extract-imports';
import { ANY_FORBIDDEN, RUNTIME_FORBIDDEN, type Violation } from './import-boundaries';
import { targetZone } from './target-zone';
import { zoneOf } from './zone-of';

export function checkFile(file: string, text: string): Violation[] {
  const zone = zoneOf(file);
  if (zone === 'other') return [];
  const violations: Violation[] = [];
  for (const ref of extractImports(text)) {
    const target = targetZone(file, ref.specifier);
    const runtimeBad = !ref.typeOnly && (RUNTIME_FORBIDDEN[zone]?.includes(target) ?? false);
    const anyBad = ANY_FORBIDDEN[zone]?.includes(target) ?? false;
    const typeDbBad = zone === 'client' && ref.typeOnly && target === 'db';
    if (runtimeBad || anyBad || typeDbBad) {
      violations.push({
        file,
        line: ref.line,
        specifier: ref.specifier,
        rule: `${zone} ${ref.typeOnly ? 'type' : 'runtime'}-imports ${target}`,
      });
    }
  }
  return violations;
}
