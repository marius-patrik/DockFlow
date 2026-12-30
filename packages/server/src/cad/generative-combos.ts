import { normalizeGenerativeStudy } from '@dockflow/client/lib/cad/normalize-generative-study';
import type { CadGenerativeStudy } from '@dockflow/client/lib/cad-types';

export function generativeCombos(study: CadGenerativeStudy) {
  const normalized = normalizeGenerativeStudy(study);
  const candidates = normalized.materialCandidates.length
    ? normalized.materialCandidates
    : [{ materialId: 'aluminium-6061', costPerKg: 10 }];
  const manufacturing = normalized.manufacturing.length
    ? normalized.manufacturing
    : [{ id: 'unrestricted', method: 'unrestricted' as const }];
  return candidates.flatMap((candidate) => manufacturing.map((method) => ({ candidate, method })));
}
