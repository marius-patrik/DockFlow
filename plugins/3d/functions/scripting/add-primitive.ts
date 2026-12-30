import type { BlenderObject } from '../scene-types';
import type { ScriptRuntimeValue } from '../scripting-interpreter';
import { asVec3 } from './as-vec3';
import { objectFacade } from './object-facade';
import type { ScriptRuntime } from './script-runtime';
import { scriptingId } from './scripting-id';
import { uniqueObjectName } from './unique-object-name';

export function addPrimitive(
  runtime: ScriptRuntime,
  primitive: BlenderObject['primitive'],
  label: string,
  kwargs: Record<string, ScriptRuntimeValue>,
): ScriptRuntimeValue {
  const location = asVec3(kwargs.location) ?? [0, 0, 0];
  const scale = asVec3(kwargs.scale) ?? [1, 1, 1];
  const radius = typeof kwargs.radius === 'number' ? kwargs.radius : null;
  const object: BlenderObject = {
    id: scriptingId('object'),
    name: uniqueObjectName(runtime.document, label),
    kind: 'primitive',
    primitive,
    transform: {
      position: location,
      rotation: asVec3(kwargs.rotation) ?? [0, 0, 0],
      scale: radius ? [radius, radius, radius] : scale,
    },
    color: '#8a8f98',
    visible: true,
  };
  runtime.document.objects.push(object);
  runtime.selected = new Set([object.id]);
  runtime.activeId = object.id;
  return objectFacade(runtime, object);
}
