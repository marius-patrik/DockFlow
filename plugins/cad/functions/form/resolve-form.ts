import type { CadFormFeature } from '../../cad-types';
import { analyzeForm } from './analyze-form';
import { bodyFromNet } from './body-from-net';
import { expandFormSymmetry } from './expand-form-symmetry';
import type { ResolvedForm } from './form-analysis-types';
import { interpolateFormNet } from './interpolate-form-net';
import { netFromBody } from './net-from-body';
import { normalizeFormBody } from './normalize-form-body';
import { resolveFormBody } from './resolve-form-body';
import { resolveFormNet } from './resolve-form-net';
import { validateForm } from './validate-form';

/**
 * Resolve a form feature in both models: primitive-net features
 * (primitive/size/operations) resolve through the net engine,
 * body features (body/finish) through the body engine, and the
 * result carries both shapes so either consumer can read it.
 */
export function resolveForm(
  feature: Partial<CadFormFeature> & Record<string, unknown>,
): ResolvedForm {
  const hasBody =
    typeof feature.body === 'object' && feature.body !== null && !Array.isArray(feature.body);
  const hasNetInput =
    feature.primitive !== undefined ||
    feature.operations !== undefined ||
    feature.size !== undefined ||
    feature.segments !== undefined ||
    feature.origin !== undefined ||
    feature.selectionMode !== undefined;
  if (hasBody && !hasNetInput) {
    const resolved = resolveFormBody(feature);
    const { body } = normalizeFormBody(feature.body);
    const net = netFromBody(expandFormSymmetry(body));
    const smooth = interpolateFormNet(net, 1);
    return {
      primitive: 'box',
      displayMode: resolved.displayMode,
      selectionMode: 'vertex',
      net,
      smooth: { vertexCount: smooth.vertices.length, faceCount: smooth.faces.length },
      analysis: analyzeForm(net),
      state: {
        symmetry:
          body.symmetry?.kind === 'mirror' ? { plane: body.symmetry.plane, offset: 0 } : null,
        thicken: resolved.thickenMm ? { thickness: resolved.thickenMm, direction: 'both' } : null,
        convert: resolved.finish as 'solid' | 'surface',
      },
      warnings: resolved.warnings,
      body,
      finish: resolved.finish as 'solid' | 'surface',
      thickenMm: resolved.thickenMm,
      subdivision: resolved.subdivision,
      symmetry: resolved.symmetry,
      validation: resolved.validation,
    };
  }
  const netResolved = resolveFormNet(feature);
  if (hasBody) {
    const resolved = resolveFormBody(feature);
    const { body } = normalizeFormBody(feature.body);
    return {
      ...netResolved,
      warnings: [...netResolved.warnings, ...resolved.warnings],
      body,
      finish: resolved.finish as 'solid' | 'surface',
      thickenMm: resolved.thickenMm,
      subdivision: resolved.subdivision,
      symmetry: resolved.symmetry,
      validation: resolved.validation,
    };
  }
  const body = bodyFromNet(netResolved.net);
  return {
    ...netResolved,
    body,
    finish: netResolved.state.convert ?? 'solid',
    thickenMm: netResolved.state.thicken?.thickness ?? 0,
    subdivision: 1,
    symmetry: null,
    validation: validateForm(body),
  };
}
