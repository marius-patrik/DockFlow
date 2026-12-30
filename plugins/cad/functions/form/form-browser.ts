import { resolveFormBody } from './resolve-form-body';

export function formBrowser(features: Array<Record<string, unknown>>) {
  return features
    .filter((feature) => feature.kind === 'form')
    .map((feature) => {
      const resolved = resolveFormBody(feature);
      return {
        id: String(feature.id ?? ''),
        name: String(feature.name ?? 'Form'),
        finish: resolved.finish as 'solid' | 'surface',
        closed: resolved.validation.closed,
        faces: resolved.validation.faces,
        suppressed: Boolean(feature.suppressed),
      };
    });
}
