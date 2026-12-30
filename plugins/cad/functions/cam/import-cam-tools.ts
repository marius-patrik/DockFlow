import type { CadCamTool } from '../../cad-types';
import { normalizeCamTool } from './normalize-cam-tool';

export function importCamTools(json: string): CadCamTool[] {
  const parsed = JSON.parse(json) as { tools?: CadCamTool[] | undefined } | CadCamTool[];
  const list = Array.isArray(parsed) ? parsed : (parsed.tools ?? []);
  if (!Array.isArray(list) || list.length === 0 || list.length > 500)
    throw new Error('tool file contains no tools');
  return list.map((entry) => {
    if (!entry.id || !entry.name || !entry.kind) throw new Error('tool entry missing id/name/kind');
    return normalizeCamTool(entry);
  });
}
