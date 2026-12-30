import type { CadCamSetup, CadDesign } from '@dockflow/plugin-cad/functions/cad-types';
import { TRPCError } from '@trpc/server';

export function findCamSetup(document: CadDesign, setupId: string): CadCamSetup {
  const setup = (document.camSetups ?? []).find((entry) => entry.id === setupId);
  if (!setup) throw new TRPCError({ code: 'NOT_FOUND', message: `unknown CAM setup ${setupId}` });
  return setup;
}
