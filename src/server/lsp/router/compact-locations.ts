import { compactLocation } from './compact-location';
import { RESULT_CAP } from './router-inputs';

export function compactLocations(workspaceRoot: string, raw: unknown): unknown {
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return {
    total: list.length,
    locations: list.slice(0, RESULT_CAP).map((entry) => compactLocation(workspaceRoot, entry)),
  };
}
