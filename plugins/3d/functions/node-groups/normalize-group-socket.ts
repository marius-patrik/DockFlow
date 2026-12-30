import type { BlenderNodeGroupSocket, BlenderSocketType } from '../scene-types';
import { clampNum } from './clamp-num';
import { socketDefault } from './socket-default';
import { SOCKET_TYPES } from './socket-types';

export function normalizeGroupSocket(value: unknown): BlenderNodeGroupSocket | null {
  const raw = (value ?? {}) as Partial<BlenderNodeGroupSocket>;
  if (typeof raw.name !== 'string' || !raw.name.trim()) return null;
  const type = SOCKET_TYPES.includes(raw.type as BlenderSocketType)
    ? (raw.type as BlenderSocketType)
    : 'float';
  const min =
    type === 'float' && typeof raw.min === 'number' && Number.isFinite(raw.min)
      ? raw.min
      : undefined;
  const max =
    type === 'float' && typeof raw.max === 'number' && Number.isFinite(raw.max)
      ? raw.max
      : undefined;
  let def = socketDefault(raw.default, type);
  if (typeof def === 'number') def = clampNum(def, min ?? -1e6, max ?? 1e6, def);
  return {
    name: raw.name.trim().slice(0, 100),
    type,
    ...(def !== undefined ? { default: def } : {}),
    ...(typeof raw.tooltip === 'string' && raw.tooltip
      ? { tooltip: raw.tooltip.slice(0, 500) }
      : {}),
    ...(typeof raw.panel === 'string' && raw.panel.trim()
      ? { panel: raw.panel.trim().slice(0, 100) }
      : {}),
    ...(min !== undefined ? { min } : {}),
    ...(max !== undefined ? { max } : {}),
  };
}
