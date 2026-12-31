import { clamp, RATING_ORDER, type VideoProfileDefaults } from './video-and-more';

export function evaluateProfileDefaults(
  profile: VideoProfileDefaults,
  action: {
    kind: 'play' | 'sout' | 'convert';
    rating?: string | undefined;
    volume?: number | undefined;
  },
) {
  const refusals: string[] = [];
  if (action.kind === 'sout' && profile.allowSout === false)
    refusals.push('stream output disabled for this profile');
  if (action.kind === 'convert' && profile.allowConvert === false)
    refusals.push('convert disabled for this profile');
  if (profile.ratingsCap && action.rating) {
    const cap = RATING_ORDER.indexOf(profile.ratingsCap.toUpperCase());
    const rating = RATING_ORDER.indexOf(action.rating.toUpperCase());
    if (cap >= 0 && rating > cap)
      refusals.push(`rating ${action.rating} exceeds cap ${profile.ratingsCap}`);
    if (cap >= 0 && rating < 0)
      refusals.push(`unknown rating ${action.rating} blocked by cap ${profile.ratingsCap}`);
  }
  const maxVolume = clamp(profile.maxVolume ?? 1, 0, 1);
  return {
    allowed: refusals.length === 0,
    refusals,
    effectiveVolume: clamp(action.volume ?? maxVolume, 0, maxVolume),
    autoplay: profile.autoplay ?? true,
  };
}
