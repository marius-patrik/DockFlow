import { defaultMetaballElement } from './default-metaball-element';
import type { BlenderMetaball, MetaballElementType } from './scene-types';

export function defaultMetaball(type: MetaballElementType = 'ball'): BlenderMetaball {
  return {
    elements: [defaultMetaballElement(type)],
    threshold: 0.6,
    resolution: 0.08,
    renderResolution: 0.04,
    display: 'mesh',
  };
}
