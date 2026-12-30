import type { CadCamTool, CadDesign } from '../../cad-types';
import { CAM_TOOL_LIBRARY } from './cam-catalogue';
import { normalizeCamTool } from './normalize-cam-tool';

export function camToolsForDesign(design: CadDesign): CadCamTool[] {
  const custom = (design.camTools ?? []).map(normalizeCamTool);
  const customIds = new Set(custom.map((entry) => entry.id));
  return [...CAM_TOOL_LIBRARY.filter((entry) => !customIds.has(entry.id)), ...custom];
}
