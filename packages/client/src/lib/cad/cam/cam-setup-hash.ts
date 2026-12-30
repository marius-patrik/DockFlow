import type { CadCamBounds, CadCamSetup, CadCamTool } from '../../cad-types';

/** Stable hash of everything a generation depends on (stale flagging). */
export function camSetupHash(
  setup: CadCamSetup,
  tools: CadCamTool[],
  modelBounds: CadCamBounds | null,
): string {
  const used = setup.operations.map((op) => tools.find((t) => t.id === op.toolId) ?? op.toolId);
  const text = JSON.stringify({ setup: { ...setup, generatedHash: undefined }, used, modelBounds });
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
  return hash.toString(16).padStart(8, '0');
}
