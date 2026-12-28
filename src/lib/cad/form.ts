/**
 * Form / T-spline sculpting engine (Fusion parity §6, slice 33;
 * contracts .agents/notes/plans/cad-form-sculpting.md and
 * docs/plans/cad-form.md). Two pure quad control-net models share
 * this module: the primitive-net model (formPrimitiveNet +
 * operation replay + analysis) and the editable-body model
 * (formPrimitive + direct body operations on CadFormBody), both
 * used by the panel, the cad.form.* procedures (auto-MCP) and
 * tests; the OCCT kernel re-derives the finished B-rep from the
 * same net/body. Units mm/degrees. Junk-tolerant: resolvers warn,
 * never throw. subdivideForm/interpolateForm dispatch on the
 * net-vs-body shape; resolveForm returns both resolutions.
 */

/** Split into declaration parts under ./form/ so no single file is a god-file. */
export {
  FORM_PRIMITIVES,
  FORM_DISPLAY_MODES,
  FORM_SELECTION_MODES,
  FORM_CONVERT_TARGETS,
  FORM_SYMMETRY_PLANES,
  FORM_OPERATIONS,
  formCatalogue,
  edgeKey,
  formPrimitiveNet,
  formNetFromRect,
} from './form/part-01';
export type { Vec3, FormSymmetryPlane, FormNet, FormState } from './form/part-01';
export {
  applyFormOperations,
  analyzeForm,
  normalizeFormBody,
  weldCoincident,
} from './form/part-02';
export type { FormAnalysis, ResolvedForm } from './form/part-02';
export {
  formPrimitive,
  formEdges,
  selectionVertices,
  editForm,
  insertFormEdge,
  insertFormPoint,
  bridgeForm,
  fillFormHole,
  setFormCrease,
  weldFormVertices,
  mergeFormEdges,
  expandFormSymmetry,
  clearFormSymmetry,
  thickenForm,
  pullForm,
  formFromFaceGrid,
} from './form/part-03';
export type { FormEdge } from './form/part-03';
export {
  validateForm,
  formBrowser,
  subdivideForm,
  interpolateForm,
  resolveForm,
} from './form/part-04';
