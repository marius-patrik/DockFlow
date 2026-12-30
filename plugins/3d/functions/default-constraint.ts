import type { BlenderConstraint } from './scene-types';

export const defaultConstraint = (
  type: BlenderConstraint['type'],
  id: string,
  targetId: string | null,
): BlenderConstraint => {
  const base = {
    id,
    name: type.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
    enabled: true,
    influence: 1,
    axes: [true, true, true] as [boolean, boolean, boolean],
    targetId,
  };
  switch (type) {
    case 'limitLocation':
      return { ...base, type, min: [-5, -5, -5], max: [5, 5, 5] };
    case 'limitRotation':
      return {
        ...base,
        type,
        min: [-Math.PI, -Math.PI, -Math.PI],
        max: [Math.PI, Math.PI, Math.PI],
      };
    case 'limitScale':
      return { ...base, type, min: [0.1, 0.1, 0.1], max: [10, 10, 10] };
    default:
      return { ...base, type };
  }
};
