import { type SwitchTourStep, VISUAL_PROFILE_IDS } from './visual-regression';

export function switchTourSteps(
  profileIds: readonly string[] = VISUAL_PROFILE_IDS,
): SwitchTourStep[] {
  const fontSize = (index: number) => 13 + index;
  const forward = profileIds.map((profileId, index) => ({
    profileId,
    lap: 'forward' as const,
    editorFontSize: fontSize(index),
    screenshot: `.dev/tests/visual/switch-tour/forward-${profileId}.png`,
  }));
  const reverse = [...profileIds].reverse().map((profileId) => ({
    profileId,
    lap: 'reverse' as const,
    editorFontSize: fontSize(profileIds.indexOf(profileId)),
    screenshot: `.dev/tests/visual/switch-tour/reverse-${profileId}.png`,
  }));
  return [...forward, ...reverse];
}
