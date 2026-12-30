import { findImage } from './find-image';
import type { ImageStatistics } from './images';
import type { BlenderSceneDocument } from './scene-types';

export function imageStatistics(document: BlenderSceneDocument): ImageStatistics {
  const images = document.images ?? [];
  const users: Record<string, number> = {};
  const bump = (id: string | null | undefined) => {
    if (id) users[id] = (users[id] ?? 0) + 1;
  };
  for (const material of document.materials ?? []) {
    for (const slot of material.paintSlots ?? []) bump(slot.imageId);
    for (const node of material.nodeTree?.nodes ?? []) {
      if (node.type === 'imageTexture' || node.type === 'environmentTexture') {
        const ref = typeof node.props.image === 'string' ? node.props.image : '';
        if (ref) bump(findImage(document, ref)?.id);
      }
    }
  }
  return {
    total: images.length,
    packed: images.filter((i) => i.pixelsBase64).length,
    generated: images.filter((i) => i.source === 'generated').length,
    external: images.filter((i) => i.source === 'external').length,
    users,
    unused: images.filter((i) => !users[i.id] && !i.fakeUser).map((i) => i.id),
  };
}
