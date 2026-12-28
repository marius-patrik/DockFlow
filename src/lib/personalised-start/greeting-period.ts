/** Time-aware greeting period for the personalised start (UX §1). */
export type GreetingPeriod = 'morning' | 'afternoon' | 'evening';

export function greetingPeriod(hour: number): GreetingPeriod {
  const normalised = ((hour % 24) + 24) % 24;
  if (normalised >= 5 && normalised < 12) return 'morning';
  if (normalised >= 12 && normalised < 18) return 'afternoon';
  return 'evening';
}
