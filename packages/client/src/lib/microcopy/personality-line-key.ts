/**
 * Personality in low-stakes copy (UX checklist §4, TODO row 39):
 * a warm line on the empty Agent chat and the browser new-tab page,
 * rotating once a day so it stays fresh without flickering between
 * renders. Low-stakes surfaces only — errors, security and private
 * browsing keep plain copy. The two surfaces offset by one so they
 * never show the same slot on the same day.
 */
export type PersonalitySurface = 'chat' | 'newTab';

export const PERSONALITY_LINE_COUNT = 3;

export function personalityLineKey(surface: PersonalitySurface, day: number): string {
  const offset = surface === 'newTab' ? 1 : 0;
  const index =
    (((Math.floor(day) + offset) % PERSONALITY_LINE_COUNT) + PERSONALITY_LINE_COUNT) %
    PERSONALITY_LINE_COUNT;
  return `personality.${surface}${index}`;
}
