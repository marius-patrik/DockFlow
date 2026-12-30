import type { CadBody, CadDesign } from '../cad-types';
import { cleanName } from './bodies-clean-name';
import { requireComponent } from './bodies-require-component';
import { withBodies } from './bodies-with-bodies';
import { isRootComponent } from './is-root-component';
import { normalizeBodies } from './normalize-bodies';

export function addBody(design: CadDesign, body: CadBody): { document: CadDesign; body: CadBody } {
  const bodies = normalizeBodies(design);
  if (bodies.some((entry) => entry.id === body.id))
    throw new Error(`duplicate CAD body ${body.id}`);
  if (!isRootComponent(body.componentId)) requireComponent(design, body.componentId as string);
  const next: CadBody = {
    ...body,
    name: cleanName(body.name, `Body${bodies.length + 1}`),
    visible: body.visible ?? true,
  };
  return { document: withBodies(design, [...bodies, next]), body: next };
}
