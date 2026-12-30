import { isSnapZone } from './is-snap-zone';
import type { WindowRule } from './window-rules';

/** Parse persisted rules defensively; junk entries drop out. */
export function parseWindowRules(value: unknown): WindowRule[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): WindowRule[] => {
    if (!entry || typeof entry !== 'object') return [];
    const raw = entry as Record<string, unknown>;
    if (typeof raw.match !== 'string' || raw.match.length === 0) return [];
    if (raw.mode !== 'floating' && raw.mode !== 'tiled') return [];
    return [
      {
        match: raw.match,
        mode: raw.mode,
        ...(isSnapZone(raw.snapZone) ? { snapZone: raw.snapZone } : {}),
        ...(raw.alwaysOnTop === true ? { alwaysOnTop: true } : {}),
        ...(typeof raw.workspaceId === 'string' ? { workspaceId: raw.workspaceId } : {}),
      },
    ];
  });
}
