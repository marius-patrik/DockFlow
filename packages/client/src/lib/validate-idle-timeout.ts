import { IDLE_TIMEOUT_MAX, IDLE_TIMEOUT_MIN } from '@dockflow/lib/github-codespaces-copilot';

export function validateIdleTimeout(minutes: number | undefined): string | null {
  if (minutes === undefined) return null;
  if (!Number.isInteger(minutes) || minutes < IDLE_TIMEOUT_MIN || minutes > IDLE_TIMEOUT_MAX) {
    return `Idle timeout must be ${IDLE_TIMEOUT_MIN}–${IDLE_TIMEOUT_MAX} minutes.`;
  }
  return null;
}
