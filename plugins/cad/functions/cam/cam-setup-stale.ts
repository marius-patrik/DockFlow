import type { CadCamBounds, CadCamSetup, CadCamTool } from '../../cad-types';
import { camSetupHash } from './cam-setup-hash';

export function camSetupStale(
  setup: CadCamSetup,
  tools: CadCamTool[],
  modelBounds: CadCamBounds | null,
): boolean {
  return setup.generatedHash !== camSetupHash(setup, tools, modelBounds);
}
