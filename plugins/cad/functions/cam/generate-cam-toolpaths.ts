import type { CadCamBounds, CadCamResult, CadCamSetup, CadDesign } from '../../cad-types';
import { CAM_MACHINES, type GenContext } from './cam-catalogue';
import { camSetupHash } from './cam-setup-hash';
import { camToolsForDesign } from './cam-tools-for-design';
import { generateOperation } from './generate-operation';
import { resolveStockBounds } from './resolve-stock-bounds';

export function generateCamToolpaths(input: {
  design: CadDesign;
  setup: CadCamSetup;
  modelBounds: CadCamBounds | null;
}): CadCamResult {
  const tools = camToolsForDesign(input.design);
  const machineDef =
    CAM_MACHINES.find((entry) => entry.id === input.setup.machineId) ?? CAM_MACHINES[0];
  const stock = resolveStockBounds(input.setup, input.modelBounds);
  const ctx: GenContext = { setup: input.setup, stock, machine: machineDef, tools };
  const operations = input.setup.operations
    .filter((op) => !op.suppressed)
    .map((op) => generateOperation(ctx, op));
  let toolChanges = 0;
  let previousTool: string | null = null;
  for (const op of operations) {
    if (op.toolId !== previousTool) toolChanges++;
    previousTool = op.toolId;
  }
  const warnings = operations.flatMap((op) => op.warnings.map((w) => `${op.name}: ${w}`));
  if (operations.length === 0) warnings.push('setup has no active operations');
  return {
    setupId: input.setup.id,
    setupName: input.setup.name,
    hash: camSetupHash(input.setup, tools, input.modelBounds),
    stockBounds: stock,
    operations,
    totalTimeSeconds: operations.reduce((sum, op) => sum + op.timeSeconds, 0) + toolChanges * 8,
    toolChanges,
    warnings,
  };
}
