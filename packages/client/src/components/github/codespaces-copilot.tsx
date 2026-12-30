export const STATE_KEYS: Record<string, string> = {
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

export const PLAN_KEYS: Record<string, string> = {
  business: 'planBusiness',
  enterprise: 'planEnterprise',
  individual: 'planIndividual',
  free: 'planFree',
};

export const POLICY_KEYS: Record<string, string> = {
  allow: 'policyAllowed',
  block: 'policyBlocked',
  unconfigured: 'policyNotConfigured',
  assign_all: 'policyAssignAll',
  assign_selected: 'policyAssignSelected',
  disabled: 'policyDisabled',
};

export const SECRET_ERROR_KEYS: Array<[string, string]> = [
  ['Secret name is required.', 'secretRequired'],
  ['Secret name is too long.', 'secretTooLong'],
  ['must not start with a digit', 'secretInvalid'],
  ['must not start with GITHUB_', 'secretGithubPrefix'],
];
