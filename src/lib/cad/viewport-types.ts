/** CAD viewport/navigation/selection types (Fusion parity §2).
 * Persisted inside the design document as `design.viewport`. */

export type CadVec3 = [number, number, number];

export type CadStandardView =
  | 'front'
  | 'back'
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'isometric'
  | 'home';

export type CadDisplayStyle =
  | 'shaded'
  | 'shaded-edges'
  | 'wireframe'
  | 'wireframe-hidden';

export type CadSelectionFilter =
  | 'bodies'
  | 'faces'
  | 'edges'
  | 'vertices'
  | 'sketches'
  | 'components'
  | 'joints';

export interface CadCameraPose {
  /** Unit direction from target toward camera. */
  direction: CadVec3;
  up: CadVec3;
  target: CadVec3;
  distance: number;
}

export interface CadNamedView {
  id: string;
  name: string;
  pose: CadCameraPose;
  workspace: 'design' | 'render' | 'animation';
}

export interface CadSelectionSet {
  id: string;
  name: string;
  memberIds: string[];
}

export interface CadViewportState {
  pose: CadCameraPose;
  homePose: CadCameraPose;
  namedViews: CadNamedView[];
  cameraMode: 'perspective' | 'orthographic';
  /** Focal length mm (perspective); fov derives from it. */
  focalLength: number;
  orbitMode: 'free' | 'turntable' | 'constrained';
  displayStyle: CadDisplayStyle;
  hiddenLineQuality: 'low' | 'medium' | 'high';
  background: string;
  backgroundGradient: boolean;
  gridVisible: boolean;
  gridSpacing: number;
  originVisible: boolean;
  groundVisible: boolean;
  shadowsVisible: boolean;
  componentColourCycling: boolean;
  bodyOpacity: number;
  sectionEnabled: boolean;
  sectionAxis: 'x' | 'y' | 'z';
  sectionOffset: number;
  sectionFlipped: boolean;
  sectionCapColour: string;
  hiddenIds: string[];
  selectionFilter: CadSelectionFilter;
  selectionSets: CadSelectionSet[];
  treeFilter: string;
  treeCollapsedIds: string[];
}
