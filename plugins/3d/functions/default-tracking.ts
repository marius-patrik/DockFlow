import type { BlenderTracking } from './scene-types';

export function defaultTracking(): BlenderTracking {
  return {
    clip: {
      source: '',
      frameStart: 1,
      frameEnd: 250,
      startFrame: 1,
      offset: 0,
      proxyEnabled: false,
      proxySizePercent: 50,
      timecode: 'none',
      displayAspect: 1,
      scopes: true,
      metadata: true,
      annotations: [],
    },
    tracks: [],
    activeTrackId: '',
    solve: {
      focalLength: 35,
      principalPoint: [0.5, 0.5],
      distortion: { k1: 0, k2: 0, k3: 0, p1: 0, p2: 0 },
      keyframeA: 1,
      keyframeB: 100,
      tripod: false,
      refineFocal: true,
      refinePrincipalPoint: false,
      refineDistortion: true,
      error: 0,
    },
    sceneSetup: {
      originTrackId: '',
      floorTrackIds: [],
      xAxisTrackId: '',
      yAxisTrackId: '',
      scaleDistance: 1,
      cameraName: 'Tracking Camera',
    },
    stabilization: {
      translationTrackId: '',
      rotationTrackId: '',
      scaleTrackId: '',
      anchorFrame: 1,
      autoscale: true,
      influence: 1,
    },
    masks: [],
  };
}
