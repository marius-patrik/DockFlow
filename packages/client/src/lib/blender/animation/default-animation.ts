import type { BlenderAnimationData } from '../scene-types';

export function defaultAnimation(): BlenderAnimationData {
  return {
    frameStart: 1,
    frameEnd: 250,
    frameStep: 1,
    fps: 24,
    previewStart: 1,
    previewEnd: 250,
    usePreviewRange: false,
    timeRemapOld: 100,
    timeRemapNew: 100,
    autoKey: false,
    autoKeyMode: 'addReplace',
    autoKeyOnlyActiveSet: false,
    activeKeyingSetId: 'locRotScale',
    actions: [],
    drivers: [],
    nlaTracks: [],
    markers: [],
    shapeKeys: [],
    keyingSets: [],
  };
}
