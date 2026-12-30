/**
 * Form / T-spline sculpting engine (Fusion parity §6, slice 33;
 * contract .agents/requirements/cad-form.md). Two pure quad control-net models share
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
  FORM_CONVERT_TARGETS,
  FORM_DISPLAY_MODES,
  FORM_PRIMITIVES,
  FORM_SELECTION_MODES,
  FORM_SYMMETRY_PLANES,
  formCatalogue,
  formNetFromRect,
  formPrimitiveNet,
} from '@dockflow/plugin-cad/functions/form/part-01';

export {
  analyzeForm,
  applyFormOperations,
  normalizeFormBody,
} from '@dockflow/plugin-cad/functions/form/part-02';

export {
  bridgeForm,
  clearFormSymmetry,
  editForm,
  expandFormSymmetry,
  fillFormHole,
  formEdges,
  formFromFaceGrid,
  formPrimitive,
  insertFormEdge,
  insertFormPoint,
  mergeFormEdges,
  pullForm,
  selectionVertices,
  setFormCrease,
  thickenForm,
  weldFormVertices,
} from '@dockflow/plugin-cad/functions/form/part-03';
export {
  formBrowser,
  interpolateForm,
  resolveForm,
  subdivideForm,
  validateForm,
} from '@dockflow/plugin-cad/functions/form/part-04';
