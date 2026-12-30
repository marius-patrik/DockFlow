import { RETENTION_MAX_MINUTES } from '@dockflow/lib/github-codespaces-copilot';

export function validateRetention(minutes: number | undefined): string | null {
  if (minutes === undefined) return null;
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > RETENTION_MAX_MINUTES) {
    return 'Retention must be 0–43200 minutes (30 days).';
  }
  return null;
}
