import type { CadDesign, CadFeature } from '../cad-types';
import { activeComponentId } from './active-component-id';
import { ROOT_COMPONENT_ID } from './bodies';

/** Stamp a new feature with the active component owner. */
export function stampActiveComponent<T extends CadFeature>(design: CadDesign, feature: T): T {
  const active = activeComponentId(design);
  if (active === ROOT_COMPONENT_ID) return feature;
  return { ...feature, componentId: active };
}
