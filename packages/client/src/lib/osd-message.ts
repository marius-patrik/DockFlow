import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import { normalizeOsdStyle } from './normalize-osd-style';
import type { OsdStyle } from './video-playback-depth';

export function osdMessage(kind: string, value: string, style: PartialUndefined<OsdStyle> | null) {
  const normalized = normalizeOsdStyle(style);
  return {
    show: normalized.enabled && value.trim().length > 0,
    kind: kind.slice(0, 40),
    text: value.slice(0, 200),
    ...normalized,
  };
}
