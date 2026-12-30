import type { ZoneState, ZoneStateValue } from './simulation-repeat-zones';

export function copyState(state: ZoneState): Record<string, ZoneStateValue> {
  const copy: Record<string, ZoneStateValue> = {};
  for (const [name, value] of Object.entries(state)) {
    copy[name] = Array.isArray(value) ? [value[0], value[1], value[2]] : value;
  }
  return copy;
}
