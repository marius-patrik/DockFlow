const STATE_KEYS: Record<string, string> = {
  Available: 'stateRunning',
  Shutdown: 'stateStopped',
  Starting: 'stateStarting',
  ShuttingDown: 'stateStopping',
  Provisioning: 'stateProvisioning',
  Queued: 'stateQueued',
  Created: 'stateCreated',
  Awaiting: 'stateAwaiting',
  Unavailable: 'stateUnavailable',
  Archived: 'stateArchived',
  Failed: 'stateFailed',
  Exporting: 'stateExporting',
  Updating: 'stateUpdating',
  Rebuilding: 'stateRebuilding',
  Moved: 'stateMoved',
  Deleted: 'stateDeleted',
  Unknown: 'stateUnknown',
};

/** Localise a GitHub codespace state; unknown values pass through raw. */
export function codespaceStateLabel(t: (key: string) => string, state: string): string {
  const key = STATE_KEYS[state];
  return key ? t(`repository.codespaces.${key}`) : state;
}
