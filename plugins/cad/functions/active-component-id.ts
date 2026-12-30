import type { CadDesign } from '../cad-types';
import { ROOT_COMPONENT_ID } from './bodies';
import { isRootComponent } from './is-root-component';

export function activeComponentId(design: CadDesign): string {
  const active = design.activeComponentId;
  if (isRootComponent(active)) return ROOT_COMPONENT_ID;
  return (design.components ?? []).some((entry) => entry.id === active)
    ? (active as string)
    : ROOT_COMPONENT_ID;
}
