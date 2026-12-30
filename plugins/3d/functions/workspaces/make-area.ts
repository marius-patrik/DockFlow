import type { BlenderEditorArea, BlenderEditorType } from '../scene-types';
import { defaultRegions } from './default-regions';
import { workspacesId } from './workspaces-id';

export function makeArea(
  type: BlenderEditorType,
  x: number,
  y: number,
  width: number,
  height: number,
  id?: string,
): BlenderEditorArea {
  return { id: id ?? workspacesId('area'), type, x, y, width, height, regions: defaultRegions() };
}
