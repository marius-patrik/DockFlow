export function codespaceStateLabel(state: string): string {
  const labels: Record<string, string> = {
    Available: 'Running',
    Shutdown: 'Stopped',
    Starting: 'Starting',
    ShuttingDown: 'Stopping',
    Provisioning: 'Provisioning',
    Queued: 'Queued',
    Created: 'Created',
    Awaiting: 'Awaiting',
    Unavailable: 'Unavailable',
    Archived: 'Archived',
    Failed: 'Failed',
    Exporting: 'Exporting',
    Updating: 'Updating',
    Rebuilding: 'Rebuilding',
    Moved: 'Moved',
    Deleted: 'Deleted',
    Unknown: 'Unknown',
  };
  return labels[state] ?? state;
}
