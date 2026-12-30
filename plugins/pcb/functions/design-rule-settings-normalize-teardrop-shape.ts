import type { TeardropShape } from './board-setup';
import { bool } from './design-rule-settings-bool';
import { clamp } from './design-rule-settings-clamp';
import { isRecord } from './design-rule-settings-is-record';

export function normalizeTeardropShape(raw: unknown, base: TeardropShape): TeardropShape {
  const source = isRecord(raw) ? raw : {};
  return {
    enabled: bool(source.enabled, base.enabled),
    pads: bool(source.pads, base.pads),
    vias: bool(source.vias, base.vias),
    lengthRatio: clamp(source.lengthRatio, 0.1, 10, base.lengthRatio),
    widthRatio: clamp(source.widthRatio, 0.1, 2, base.widthRatio),
    maxLengthMm: clamp(source.maxLengthMm, 0.05, 20, base.maxLengthMm),
    curved: bool(source.curved, base.curved),
  };
}
