import type { CadCamTool } from '../../cad-types';

export function exportCamTools(tools: CadCamTool[]): string {
  return JSON.stringify({ format: 'dockflow-cam-tools', version: 1, tools }, null, 2);
}
