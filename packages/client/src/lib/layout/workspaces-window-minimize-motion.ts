import { getSettingsValues } from '@/lib/get-settings-values';
import { motionAllowsAnimation } from '@/lib/motion-preference/motion-allows-animation';
import { resolveMotionPreference } from '@/lib/motion-preference/resolve-motion-preference';
import { resolveWindowMinimizeEffect } from '@/lib/window-minimize/resolve-window-minimize-effect';

/** Minimize motion choice from settings; reduced motion always wins. */
export function windowMinimizeMotion() {
  const values = getSettingsValues();
  const osReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    effect: resolveWindowMinimizeEffect(values['appearance.windowMinimizeEffect']),
    intoIcon: values['general.pinnedDockMinimizeIntoIcon'] !== false,
    motionAllowed: motionAllowsAnimation(
      resolveMotionPreference(values['appearance.motion'], osReduced),
    ),
  };
}
