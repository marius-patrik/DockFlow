import { findImage } from './find-image';
import { imageStatistics } from './image-statistics';
import type { ImageOperator } from './images';
import { normalizeImage } from './normalize-image';
import { normalizeImages } from './normalize-images';
import { packImage } from './pack-image';
import type { BlenderImage, BlenderSceneDocument } from './scene-types';
import { uniqueImageName } from './unique-image-name';

export function applyImageOperator(
  document: BlenderSceneDocument,
  operator: ImageOperator,
  imageId?: string,
  newId?: string,
): BlenderImage[] {
  normalizeImages(document);
  const images = document.images ?? [];
  if (operator === 'purgeUnused') {
    const unused = new Set(imageStatistics(document).unused);
    document.images = images.filter((i) => !unused.has(i.id));
    normalizeImages(document);
    return document.images ?? [];
  }
  const image = imageId ? findImage(document, imageId) : undefined;
  if (!image) throw new Error('Image not found');
  switch (operator) {
    case 'duplicate': {
      const copy = normalizeImage({
        ...image,
        id: newId ?? `${image.id}.copy`,
        name: uniqueImageName(images, `${image.name} Copy`),
      });
      images.push(copy);
      break;
    }
    case 'delete':
      document.images = images.filter((i) => i.id !== image.id);
      break;
    case 'toggleFakeUser':
      image.fakeUser = !image.fakeUser;
      break;
    case 'pack':
      packImage(image);
      break;
    case 'reload':
      // Generated images regenerate; packed/external keep the
      // packed copy (the reloadable source of truth on the server).
      if (image.source === 'generated') delete image.pixelsBase64;
      break;
  }
  normalizeImages(document);
  return document.images ?? [];
}
