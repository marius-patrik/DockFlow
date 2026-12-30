import type { BlenderImage, BlenderSceneDocument } from './scene-types';

export function findImage(document: BlenderSceneDocument, ref: string): BlenderImage | undefined {
  const images = document.images ?? [];
  return images.find((i) => i.id === ref) ?? images.find((i) => i.name === ref);
}
