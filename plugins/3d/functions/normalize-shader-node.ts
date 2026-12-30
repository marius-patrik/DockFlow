import { c } from './c';
import type { BlenderNodeGroup, BlenderShaderNode, BlenderSocketValue, Vec3 } from './scene-types';
import { shaderNodeDef } from './shader-node-def';
import { shaderNodeDefFor } from './shader-node-def-for';
import { clampNum } from './shader-nodes-clamp-num';
import { socketValue } from './shader-nodes-socket-value';

export function normalizeShaderNode(
  value: unknown,
  index = 0,
  groups: BlenderNodeGroup[] = [],
  owner?: BlenderNodeGroup,
): BlenderShaderNode | null {
  const raw = (value ?? {}) as Partial<BlenderShaderNode>;
  const baseDef = typeof raw.type === 'string' ? shaderNodeDef(raw.type) : undefined;
  if (!baseDef) return null;
  const def =
    shaderNodeDefFor(
      { type: baseDef.type, props: (raw.props ?? {}) as BlenderShaderNode['props'] },
      groups,
      owner,
    ) ?? baseDef;
  const inputs: Record<string, BlenderSocketValue> = {};
  for (const socket of def.inputs) {
    if (socket.type !== 'shader')
      inputs[socket.name] = socketValue(raw.inputs?.[socket.name], socket);
  }
  // A group instance whose data-block is missing keeps its stored
  // input values verbatim, so re-adding the group restores them.
  if (baseDef.type === 'group' && def.inputs.length === 0) {
    for (const [name, stored] of Object.entries(raw.inputs ?? {}).slice(0, 64)) {
      inputs[name.slice(0, 100)] =
        typeof stored === 'number'
          ? clampNum(stored, -1e6, 1e6, 0)
          : socketValue(stored, c(name, [0, 0, 0]));
    }
  }
  const props: Record<string, string | number | boolean> = { ...(def.props ?? {}) };
  for (const [key, val] of Object.entries(raw.props ?? {})) {
    if (typeof val === 'string') props[key] = val.slice(0, 500);
    else if (typeof val === 'number' && Number.isFinite(val)) props[key] = val;
    else if (typeof val === 'boolean') props[key] = val;
  }
  const stops = Array.isArray(raw.stops)
    ? raw.stops
        .slice(0, 32)
        .map((stop) => ({
          position: clampNum(stop?.position, 0, 1, 0),
          color: socketValue(stop?.color, c('stop', [0, 0, 0])) as Vec3,
        }))
        .sort((a, b) => a.position - b.position)
    : undefined;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 100) : `node:${index}`,
    type: baseDef.type,
    name:
      typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 100) : def.label,
    x: clampNum(raw.x, -10000, 10000, index * 220),
    y: clampNum(raw.y, -10000, 10000, 0),
    ...(raw.muted === true ? { muted: true } : {}),
    inputs,
    props,
    ...(stops && stops.length >= 2 ? { stops } : {}),
  };
}
