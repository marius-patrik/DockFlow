import {
  ARRANGE_OBJECT_KINDS,
  ARRANGE_WRAPS,
  H_ALIGNS,
  H_RELATIVE_TO,
  POSITION_PRESETS,
  V_ALIGNS,
  V_RELATIVE_TO,
  WRAP_SIDES,
} from './arrange';
import { defaultObjectArrange } from './default-object-arrange';

export function arrangeCatalogue() {
  return {
    wraps: ARRANGE_WRAPS,
    wrapSides: WRAP_SIDES,
    horizontalRelativeTo: H_RELATIVE_TO,
    verticalRelativeTo: V_RELATIVE_TO,
    horizontalAligns: H_ALIGNS,
    verticalAligns: V_ALIGNS,
    objectKinds: ARRANGE_OBJECT_KINDS,
    positionPresets: POSITION_PRESETS,
    defaults: defaultObjectArrange(),
  };
}
