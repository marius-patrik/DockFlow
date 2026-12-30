import { HOME_POSE } from './viewport';
import type { CadViewportState } from './viewport-types';

export function defaultCadViewport(): CadViewportState {
  return {
    pose: HOME_POSE,
    homePose: HOME_POSE,
    namedViews: [],
    cameraMode: 'perspective',
    focalLength: 50,
    orbitMode: 'free',
    displayStyle: 'shaded-edges',
    hiddenLineQuality: 'medium',
    background: '#18181b',
    backgroundGradient: false,
    gridVisible: true,
    gridSpacing: 10,
    originVisible: true,
    groundVisible: false,
    shadowsVisible: false,
    componentColourCycling: false,
    bodyOpacity: 1,
    sectionEnabled: false,
    sectionAxis: 'x',
    sectionOffset: 0,
    sectionFlipped: false,
    sectionCapColour: '#f59e0b',
    hiddenIds: [],
    selectionFilter: 'bodies',
    selectionSets: [],
    treeFilter: '',
    treeCollapsedIds: [],
  };
}
