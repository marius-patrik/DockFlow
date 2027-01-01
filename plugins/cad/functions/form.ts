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

/** One function per file under ./form/; this entry re-exports the public surface. */

export { analyzeForm } from './form/analyze-form';
export { applyFormOperations } from './form/apply-form-operations';
export { bridgeForm } from './form/bridge-form';
export { clearFormSymmetry } from './form/clear-form-symmetry';
export { editForm } from './form/edit-form';
export { expandFormSymmetry } from './form/expand-form-symmetry';
export { fillFormHole } from './form/fill-form-hole';
export { formBrowser } from './form/form-browser';
export { formCatalogue } from './form/form-catalogue';
export { formEdges } from './form/form-edges';
export { formFromFaceGrid } from './form/form-from-face-grid';
export { formNetFromRect } from './form/form-net-from-rect';
export { formPrimitive } from './form/form-primitive';
export { formPrimitiveNet } from './form/form-primitive-net';
export {
  FORM_CONVERT_TARGETS,
  FORM_DISPLAY_MODES,
  FORM_PRIMITIVES,
  FORM_SELECTION_MODES,
  FORM_SYMMETRY_PLANES,
} from './form/form-types';
export { insertFormEdge } from './form/insert-form-edge';
export { insertFormPoint } from './form/insert-form-point';
export { interpolateForm } from './form/interpolate-form';
export { mergeFormEdges } from './form/merge-form-edges';
export { normalizeFormBody } from './form/normalize-form-body';
export { pullForm } from './form/pull-form';
export { resolveForm } from './form/resolve-form';
export { selectionVertices } from './form/selection-vertices';
export { setFormCrease } from './form/set-form-crease';
export { subdivideForm } from './form/subdivide-form';
export { thickenForm } from './form/thicken-form';
export { validateForm } from './form/validate-form';
export { weldFormVertices } from './form/weld-form-vertices';
