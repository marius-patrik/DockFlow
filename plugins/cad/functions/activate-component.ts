import type { CadDesign } from '../cad-types';
import { requireComponent } from './bodies-require-component';
import { isRootComponent } from './is-root-component';

/** Activate a component (or root): new features land in its timeline. */
export function activateComponent(design: CadDesign, componentId: string): CadDesign {
  if (isRootComponent(componentId)) return { ...design, activeComponentId: undefined };
  requireComponent(design, componentId);
  return { ...design, activeComponentId: componentId };
}
