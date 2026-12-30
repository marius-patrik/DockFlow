import type { CadDesign, CadFeature } from '../cad-types';
import { isRootComponent } from './is-root-component';

/** Features owned by a component (absent/'root' = root timeline). */
export function featuresForComponent(design: CadDesign, componentId?: string): CadFeature[] {
  return design.features.filter((feature) =>
    isRootComponent(componentId)
      ? isRootComponent(feature.componentId)
      : feature.componentId === componentId,
  );
}
