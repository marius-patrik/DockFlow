import { clampInt } from './clamp-int';
import { finite } from './finite';
import { normalizeFormBody } from './normalize-form-body';
import { validateForm } from './validate-form';

export function resolveFormBody(feature: Record<string, unknown>) {
  const warnings: string[] = [];
  if (feature.kind !== 'form') warnings.push(`unknown form feature kind: ${String(feature.kind)}`);
  const { body, warnings: bodyWarnings } = normalizeFormBody(feature.body);
  warnings.push(...bodyWarnings);
  const finish: 'solid' | 'surface' = feature.finish === 'surface' ? 'surface' : 'solid';
  const thickenMm = Math.abs(finite(feature.thickenMm, 0));
  const validation = validateForm(body);
  if (finish === 'solid' && !validation.closed && !thickenMm) {
    warnings.push('open form finishes as a surface unless thickened');
  }
  return {
    finish,
    thickenMm,
    subdivision: clampInt(feature.subdivision, 1, 0, 4),
    displayMode: body.displayMode ?? 'smoothBox',
    symmetry: body.symmetry ?? null,
    validation,
    warnings,
  };
}
