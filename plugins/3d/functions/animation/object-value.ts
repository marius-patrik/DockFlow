import type { BlenderSceneDocument } from '../scene-types';
import { finite } from './finite';

export function objectValue(
  document: BlenderSceneDocument,
  dataPath: string,
  arrayIndex: number,
): number {
  const match = /^objects\.([^.]+)\.transform\.(position|rotation|scale)$/.exec(dataPath);
  if (match) {
    const object = document.objects.find(
      (entry) => entry.id === match[1] || entry.name === match[1],
    );
    return object ? finite(object.transform[match[2] as 'position'][arrayIndex], 0) : 0;
  }
  const shape = /^shapeKeys\.([^.]+)\.value$/.exec(dataPath);
  if (shape) return document.animation?.shapeKeys.find((key) => key.id === shape[1])?.value ?? 0;
  return 0;
}
