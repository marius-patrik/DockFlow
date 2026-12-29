import { resolveSeasonalEgg, type SeasonalEggId } from './resolve-seasonal-egg';

/**
 * The one delight line on the empty workspace (UX §14). Precedence:
 * a seasonal day wins (it is today-specific), otherwise the active
 * profile's own egg — profile-authored manifest data, so any profile
 * can declare one and the shell has no per-profile branches. The
 * `general.delightEggs` setting turns both off. Static text only:
 * no animation, no confetti, reduced-motion safe by construction.
 */
export type DelightLine =
  { kind: 'seasonal'; id: SeasonalEggId } | { kind: 'profile'; text: string };

export function resolveDelightLine(input: {
  date: Date;
  profileEgg: string | undefined;
  enabled: boolean;
}): DelightLine | null {
  if (!input.enabled) return null;
  const seasonal = resolveSeasonalEgg(input.date);
  if (seasonal) return { kind: 'seasonal', id: seasonal };
  const text = input.profileEgg?.trim().slice(0, 120);
  return text ? { kind: 'profile', text } : null;
}
