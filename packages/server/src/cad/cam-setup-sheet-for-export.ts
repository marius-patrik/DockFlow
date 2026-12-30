import { camSetupSheet } from '@dockflow/plugin-cad/functions/cam-setup-sheet';
import { simulateCamToolpaths } from '@dockflow/plugin-cad/functions/simulate-cam-toolpaths';
import type { CadCamSetup, CadDesign } from '@dockflow/plugin-cad/functions/cad-types';
import { runCamGenerate } from './run-cam-generate';

/** CAM setup sheet (§1/§13), shared by the procedure + export. */
export async function camSetupSheetForExport(
  userId: string,
  document: CadDesign,
  setup: CadCamSetup,
): Promise<{ html: string; setupName: string; toolIds: string[] }> {
  const { result, modelBounds } = await runCamGenerate(userId, document, setup);
  const simulation = simulateCamToolpaths({ design: document, setup, result, modelBounds });
  return {
    html: camSetupSheet({ design: document, setup, result, simulation }),
    setupName: setup.name,
    toolIds: [...new Set(result.operations.map((op) => op.toolId))],
  };
}
