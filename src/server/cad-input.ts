/** CAD document input schemas (bounded, shared by every cad procedure). */

/** Split into declaration parts under ./cad-input/ so no single file is a god-file. */
export {
  num,
  entityInput,
  sketchHostInput,
  pointRefInput,
  constraintInput,
  threadSpecInput,
} from './cad-input/part-01';
export {
  simulationStudyInput,
  generativeStudyInput,
  camToolInput,
  camGeometryInput,
  camSurfaceInput,
  camSetupInput,
  camTemplateInput,
  drawingInput,
} from './cad-input/part-03';
export {
  renderSceneInput,
  renderGalleryInput,
  storyboardInput,
  electronicsLinkInput,
  customisationInput,
  accessibilityInput,
  documentMetaInput,
  viewportInput,
  designInput,
} from './cad-input/part-04';
