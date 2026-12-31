import type { BlenderWorkspace } from '../scene-types';
import { BUILTIN_LAYOUTS } from './builtin-layouts';
import { makeArea } from './make-area';

export function builtinWorkspaces(): BlenderWorkspace[] {
  return BUILTIN_LAYOUTS.map(([id, name, areas]) => {
    const built = areas.map(([type, x, y, w, h], i) =>
      makeArea(type, x, y, w, h, `${id}-area-${i + 1}`),
    );
    return {
      id,
      name,
      builtin: true,
      icon: id,
      areas: built,
      activeAreaId: built[0]?.id ?? '',
      pinScene: false,
      sceneName: '',
      addonFilter: [],
      propertiesTab: 'object',
    };
  });
}
