import { normaliseMenuState } from './normalise-menu-state';
import {
  type EvaluatedMenuItem,
  REASON,
  VIDEO_MENU_ITEMS,
  type VideoMenuState,
} from './video-menus';
import { met } from './video-menus-met';

export function evaluateMenus(
  state: Partial<VideoMenuState> | null | undefined,
): EvaluatedMenuItem[] {
  const normalised = normaliseMenuState(state);
  return VIDEO_MENU_ITEMS.map((menuItem) => {
    const unmet = menuItem.requires.find((requirement) => !met(requirement, normalised));
    return {
      ...menuItem,
      enabled: unmet === undefined,
      disabledReason: unmet === undefined ? null : REASON[unmet],
    };
  });
}
