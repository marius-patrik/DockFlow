import { normaliseRating } from './normalise-rating';
import { type ParentalRatingCap, VIDEO_RATINGS } from './video-privacy';

/**
 * Parental lock verdict: an item rated above the cap is locked until
 * the PIN is verified for the session. Unrated items and cap `off`
 * never lock (the cap is a ceiling on known ratings, not a whitelist).
 */
export function ratingLocked(
  itemRating: string | null | undefined,
  cap: ParentalRatingCap,
  pinVerified: boolean,
): boolean {
  if (cap === 'off' || pinVerified) return false;
  const rating = normaliseRating(itemRating);
  if (!rating) return false;
  return VIDEO_RATINGS.indexOf(rating) > VIDEO_RATINGS.indexOf(cap);
}
