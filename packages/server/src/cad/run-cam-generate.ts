import { generateCamToolpaths } from '@dockflow/plugin-cad/functions/cam';
import type {
  CadCamBounds,
  CadCamResult,
  CadCamSetup,
  CadDesign,
} from '@dockflow/plugin-cad/functions/cad-types';
import { camModelBounds } from './cam-model-bounds';

export async function runCamGenerate(
  userId: string,
  document: CadDesign,
  setup: CadCamSetup,
): Promise<{ result: CadCamResult; modelBounds: CadCamBounds | null }> {
  const modelBounds = await camModelBounds(userId, document);
  const result = generateCamToolpaths({ design: document, setup, modelBounds });
  if (setup.stock.kind === 'from-body' && !modelBounds)
    result.warnings.push('model bounds unavailable (kernel), stock fell back to the setup size');
  return { result, modelBounds };
}
