export const STATUS_KEYS: Record<string, string> = {
  active: 'stateActive',
  deleted: 'stateDeleted',
  disabled_fork: 'stateDisabledFork',
  disabled_inactivity: 'stateDisabledInactivity',
  disabled_manually: 'stateDisabledManually',
  success: 'statusSuccess',
  failure: 'statusFailure',
  cancelled: 'statusCancelled',
  skipped: 'statusSkipped',
  timed_out: 'statusTimedOut',
  action_required: 'statusActionRequired',
  neutral: 'statusNeutral',
  stale: 'statusStale',
  startup_failure: 'statusStartupFailure',
  queued: 'statusQueued',
  in_progress: 'statusInProgress',
  completed: 'statusCompleted',
  waiting: 'statusWaiting',
  requested: 'statusRequested',
  pending: 'statusPending',
  online: 'statusOnline',
  offline: 'statusOffline',
};

export interface JobShape {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  steps: Array<{ name: string; status: string; conclusion: string | null; number: number }>;
}
