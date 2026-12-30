export const STATE_KEYS: Record<string, string> = {
  open: 'repository.security.stateOpen',
  dismissed: 'repository.security.stateDismissed',
  fixed: 'repository.security.stateFixed',
  resolved: 'repository.security.stateResolved',
  all: 'repository.security.stateAllShort',
  draft: 'repository.security.stateDraft',
  triage: 'repository.security.stateTriage',
  published: 'repository.security.statePublished',
  closed: 'repository.security.stateClosed',
  approved: 'repository.security.stateApproved',
  denied: 'repository.security.stateDenied',
  expired: 'repository.security.stateExpired',
};

export const SEVERITY_KEYS: Record<string, string> = {
  critical: 'repository.security.severityCritical',
  high: 'repository.security.severityHigh',
  medium: 'repository.security.severityMedium',
  moderate: 'repository.security.severityModerate',
  low: 'repository.security.severityLow',
};

export const ECOSYSTEMS = [
  'npm',
  'pip',
  'maven',
  'nuget',
  'composer',
  'go',
  'rust',
  'rubygems',
  'erlang',
  'actions',
  'pub',
  'swift',
  'other',
] as const;

export type AdvisoryStateFilter = 'all' | 'draft' | 'triage' | 'published' | 'closed';
