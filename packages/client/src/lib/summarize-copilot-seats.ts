import type { CopilotSeatSummary } from '@dockflow/lib/github-codespaces-copilot';

export function summarizeCopilotSeats(
  seats: Array<{ lastActivityAt: string | null; pendingCancellationDate: string | null }>,
): CopilotSeatSummary {
  return {
    total: seats.length,
    active: seats.filter((seat) => seat.lastActivityAt).length,
    inactive: seats.filter((seat) => !seat.lastActivityAt).length,
    pendingCancellation: seats.filter((seat) => seat.pendingCancellationDate).length,
  };
}
