import type { CadBody, CadDesign } from '../cad-types';
import { isRootComponent } from './is-root-component';
import { normalizeBodies } from './normalize-bodies';

/** Bodies owned by one component (absent/'root' = root component). */
export function bodiesForComponent(design: CadDesign, componentId?: string): CadBody[] {
  return normalizeBodies(design).filter((body) =>
    isRootComponent(componentId)
      ? isRootComponent(body.componentId)
      : body.componentId === componentId,
  );
}
