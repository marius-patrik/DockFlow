import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

/** Replace Picture: new image, same geometry, crop and format. */
export function replacePicture(shape: SlideShape, dataUrl: string, name?: string): SlideShape {
  return {
    ...shape,
    kind: 'image',
    imageDataUrl: dataUrl,
    picturePlaceholder: false,
    name: name || shape.name,
    altText: shape.altText || name || '',
  };
}
