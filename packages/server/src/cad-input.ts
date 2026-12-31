/** CAD document input schemas (bounded, shared by every cad procedure). */

/** Split into declaration parts under ./cad-input/ so no single file is a god-file. */
export {
  constraintInput,
  entityInput,
  num,
  pointRefInput,
  sketchHostInput,
  threadSpecInput,
  vec3,
} from './cad-input/part-01';
export {
  camGeometryInput,
  camSetupInput,
  camSurfaceInput,
  drawingInput,
  generativeStudyInput,
  simulationStudyInput,
} from './cad-input/part-03';
export {
  accessibilityInput,
  customisationInput,
  designInput,
  documentMetaInput,
  electronicsLinkInput,
  renderSceneInput,
  storyboardInput,
  viewportInput,
} from './cad-input/part-04';
