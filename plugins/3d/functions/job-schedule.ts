import type { BlenderPerformance } from './scene-types';

export function jobSchedule(state: BlenderPerformance) {
  const ordered = [...state.jobs.queue].sort(
    (a, b) => b.priority - a.priority || a.createdAt - b.createdAt || a.id.localeCompare(b.id),
  );
  const running = ordered.filter((j) => j.status === 'running');
  const slots = Math.max(0, state.jobs.maxConcurrent - running.length);
  const next = ordered.filter((j) => j.status === 'queued').slice(0, slots);
  return {
    maxConcurrent: state.jobs.maxConcurrent,
    ordered,
    running: running.map((j) => j.id),
    next: next.map((j) => j.id),
    counts: {
      queued: ordered.filter((j) => j.status === 'queued').length,
      running: running.length,
      paused: ordered.filter((j) => j.status === 'paused').length,
      cancelled: ordered.filter((j) => j.status === 'cancelled').length,
      done: ordered.filter((j) => j.status === 'done').length,
    },
  };
}
