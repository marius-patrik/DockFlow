import type { BlenderEmpty, EmptyDisplayType } from './scene-types';

export function defaultEmpty(displayType: EmptyDisplayType = 'plainAxes'): BlenderEmpty {
  return {
    displayType,
    displaySize: 1,
    imageAssetId: null,
    imageOpacity: 1,
    imageOffset: [0, 0],
    imageDepth: 'default',
    showInOrthographic: true,
    showInPerspective: true,
    showInSideViews: true,
  };
}
