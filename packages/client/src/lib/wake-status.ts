import type { WakeStatus } from './video-session';

export function wakeStatus(scheduledAt: number, now: number, graceSec = 3600): WakeStatus {
  if (!scheduledAt || scheduledAt <= 0) return 'none';
  if (now < scheduledAt) return 'pending';
  return now - scheduledAt <= graceSec * 1000 ? 'due' : 'missed';
}
