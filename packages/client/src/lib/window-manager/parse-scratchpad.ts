import type { ScratchpadEntry } from './scratchpad';
import type { WindowRect } from './window-types';

function isRect(value: unknown): value is WindowRect {
  if (!value || typeof value !== 'object') return false;
  const rect = value as Record<string, unknown>;
  return ['x', 'y', 'width', 'height'].every(
    (key) => typeof rect[key] === 'number' && Number.isFinite(rect[key]),
  );
}

/** Parse persisted scratchpad entries defensively; junk drops out. */
export function parseScratchpad(value: unknown): ScratchpadEntry[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((entry): ScratchpadEntry[] => {
    if (!entry || typeof entry !== 'object') return [];
    const item = entry as Record<string, unknown>;
    if (typeof item.panelId !== 'string' || seen.has(item.panelId)) return [];
    seen.add(item.panelId);
    return [
      {
        panelId: item.panelId,
        rect: isRect(item.rect) ? item.rect : null,
        shown: item.shown === true,
      },
    ];
  });
}
