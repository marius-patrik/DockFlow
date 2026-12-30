import type { CadDesign, CadFeature } from '../cad-types';
import { stampActiveComponent } from './stamp-active-component';

/** Append a feature into the active component timeline. */
export function appendFeature(
  design: CadDesign,
  feature: CadFeature,
): { document: CadDesign; feature: CadFeature } {
  const stamped = stampActiveComponent(design, feature);
  return { document: { ...design, features: [...design.features, stamped] }, feature: stamped };
}
