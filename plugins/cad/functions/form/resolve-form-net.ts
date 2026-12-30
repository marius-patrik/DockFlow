import type {
  CadFormDisplayMode,
  CadFormFeature,
  CadFormPrimitive,
  CadFormSelectionMode,
} from '../../cad-types';
import { analyzeForm } from './analyze-form';
import { applyFormOperations } from './apply-form-operations';
import type { ResolvedForm } from './form-analysis-types';
import { formPrimitiveNet } from './form-primitive-net';
import { FORM_DISPLAY_MODES, FORM_PRIMITIVES, FORM_SELECTION_MODES } from './form-types';
import { interpolateFormNet } from './interpolate-form-net';
import { vec } from './vec';

/** Resolve a form feature: primitive net + operation replay + analysis. */
export function resolveFormNet(
  feature: Partial<CadFormFeature>,
): Omit<ResolvedForm, 'body' | 'finish' | 'thickenMm' | 'subdivision' | 'symmetry' | 'validation'> {
  const warnings: string[] = [];
  const primitive = FORM_PRIMITIVES.includes(feature.primitive as CadFormPrimitive)
    ? (feature.primitive as CadFormPrimitive)
    : 'box';
  if (feature.primitive !== undefined && primitive !== feature.primitive) {
    warnings.push(`unknown form primitive: ${String(feature.primitive)}`);
  }
  const base = formPrimitiveNet(
    primitive,
    vec(feature.size, [40, 40, 40]),
    feature.segments,
    feature.origin,
  );
  const { net, state, warnings: opWarnings } = applyFormOperations(base, feature.operations ?? []);
  const analysis = analyzeForm(net);
  const smooth = interpolateFormNet(net, 1);
  return {
    primitive,
    displayMode: FORM_DISPLAY_MODES.includes(feature.displayMode as CadFormDisplayMode)
      ? (feature.displayMode as CadFormDisplayMode)
      : 'smoothBox',
    selectionMode: FORM_SELECTION_MODES.includes(feature.selectionMode as CadFormSelectionMode)
      ? (feature.selectionMode as CadFormSelectionMode)
      : 'vertex',
    net,
    smooth: { vertexCount: smooth.vertices.length, faceCount: smooth.faces.length },
    analysis,
    state,
    warnings: [...warnings, ...opWarnings, ...analysis.warnings],
  };
}
