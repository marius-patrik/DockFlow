import {
  BLANK_FRAME_RATIO,
  type SwitchTourObservation,
  type SwitchTourStep,
} from './visual-regression';

export function switchTourVerdict(
  steps: SwitchTourStep[],
  observations: SwitchTourObservation[],
): { ok: boolean; detail: string } {
  if (observations.length !== steps.length)
    return {
      ok: false,
      detail: `switch tour observed ${observations.length}/${steps.length} stops`,
    };
  for (const [index, step] of steps.entries()) {
    const seen = observations[index];
    if (!seen || seen.profileId !== step.profileId || seen.lap !== step.lap)
      return {
        ok: false,
        detail: `switch tour stop ${index} is not ${step.lap} ${step.profileId}`,
      };
    if (seen.activeProfileId !== step.profileId)
      return {
        ok: false,
        detail: `${step.lap} ${step.profileId}: active card is ${seen.activeProfileId ?? 'none'}`,
      };
    if (seen.editorFontSize !== step.editorFontSize)
      return {
        ok: false,
        detail: `${step.lap} ${step.profileId}: editor.fontSize ${seen.editorFontSize ?? 'missing'} != seeded tweak ${step.editorFontSize}`,
      };
    if (seen.dominantRatio > BLANK_FRAME_RATIO)
      return { ok: false, detail: `${step.lap} ${step.profileId}: screenshot frame is blank` };
  }
  return {
    ok: true,
    detail: `switch tour ${steps.length} stops: every profile active on click, tweaks restored both laps, frames non-blank`,
  };
}
