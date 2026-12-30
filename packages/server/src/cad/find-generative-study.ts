import type { CadDesign, CadGenerativeStudy } from '@dockflow/plugin-cad/functions/cad-types';
import { TRPCError } from '@trpc/server';

export function findGenerativeStudy(document: CadDesign, studyId: string): CadGenerativeStudy {
  const study = (document.generativeStudies ?? []).find((entry) => entry.id === studyId);
  if (!study)
    throw new TRPCError({ code: 'NOT_FOUND', message: `unknown generative study ${studyId}` });
  return study;
}
