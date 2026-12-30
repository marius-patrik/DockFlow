import type { CadDesign } from '../cad-types';
import { requireComponent } from './bodies-require-component';

/** Ground a component to the origin; snap resets its placement. */
export function groundComponent(
  design: CadDesign,
  instanceId: string,
  grounded: boolean,
  snapToOrigin = false,
): CadDesign {
  requireComponent(design, instanceId);
  return {
    ...design,
    components: (design.components ?? []).map((entry) =>
      entry.id === instanceId
        ? {
            ...entry,
            grounded,
            transform:
              grounded && snapToOrigin
                ? {
                    translation: [0, 0, 0] as [number, number, number],
                    rotation: [0, 0, 0] as [number, number, number],
                  }
                : entry.transform,
          }
        : entry,
    ),
  };
}
