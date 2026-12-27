/**
 * Pure engine for GitHub Codespaces + Copilot settings (Repository slice
 * 26, docs/plans/github-codespaces-copilot.md): state/machine labels,
 * start/stop eligibility, create-input validation, secret-name rules and
 * Copilot plan/policy/seat summaries. Shared by the panel and the server
 * procedures so both validate identically.
 */

export const CODESPACE_STATES = [
  'Unknown',
  'Created',
  'Queued',
  'Provisioning',
  'Available',
  'Awaiting',
  'Unavailable',
  'Deleted',
  'Moved',
  'Shutdown',
  'Archived',
  'Starting',
  'ShuttingDown',
  'Failed',
  'Exporting',
  'Updating',
  'Rebuilding',
] as const;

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

/** A stopped/archived codespace can start; a running one can stop. */
export function codespaceCanStart(state: string): boolean {
  return state === 'Shutdown' || state === 'Archived' || state === 'Created';
}

export function codespaceCanStop(state: string): boolean {
  return state === 'Available';
}

export interface CodespaceMachine {
  name: string;
  displayName: string;
  cpus: number;
  memoryGb: number;
  storageGb: number;
}

export function machineLabel(machine: CodespaceMachine): string {
  const base = machine.displayName || machine.name;
  const specs = [
    machine.cpus ? `${machine.cpus} CPU` : '',
    machine.memoryGb ? `${machine.memoryGb} GB RAM` : '',
    machine.storageGb ? `${machine.storageGb} GB storage` : '',
  ].filter(Boolean);
  return specs.length ? `${base} (${specs.join(' · ')})` : base;
}

/** GitHub bounds: idle timeout 5 min–4 h; retention 0–30 days in minutes. */
export const IDLE_TIMEOUT_MIN = 5;
export const IDLE_TIMEOUT_MAX = 240;
export const RETENTION_MAX_MINUTES = 43_200;

export function validateIdleTimeout(minutes: number | undefined): string | null {
  if (minutes === undefined) return null;
  if (!Number.isInteger(minutes) || minutes < IDLE_TIMEOUT_MIN || minutes > IDLE_TIMEOUT_MAX) {
    return `Idle timeout must be ${IDLE_TIMEOUT_MIN}–${IDLE_TIMEOUT_MAX} minutes.`;
  }
  return null;
}

export function validateRetention(minutes: number | undefined): string | null {
  if (minutes === undefined) return null;
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > RETENTION_MAX_MINUTES) {
    return 'Retention must be 0–43200 minutes (30 days).';
  }
  return null;
}

/** Codespaces secret names follow Actions rules. */
export function validateCodespaceSecretName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Secret name is required.';
  if (trimmed.length > 255) return 'Secret name is too long.';
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(trimmed)) {
    return 'Secret names may contain letters, digits and underscores, and must not start with a digit.';
  }
  if (/^GITHUB_/i.test(trimmed)) return 'Secret names must not start with GITHUB_.';
  return null;
}

export function validateCodespaceDisplayName(name: string | undefined): string | null {
  if (name === undefined || name.trim() === '') return null;
  if (name.trim().length > 48) return 'Display name must be at most 48 characters.';
  return null;
}

export interface CreateCodespaceInput {
  owner: string;
  repo: string;
  branch?: string | undefined;
  machine?: string | undefined;
  displayName?: string | undefined;
  idleTimeoutMinutes?: number | undefined;
  retentionPeriodMinutes?: number | undefined;
  devcontainerPath?: string | undefined;
}

export function validateCreateCodespace(input: CreateCodespaceInput): string[] {
  const errors: string[] = [];
  if (!/^[A-Za-z0-9-]+$/.test(input.owner.trim()))
    errors.push('Owner is not a valid GitHub login.');
  if (!/^[A-Za-z0-9._-]+$/.test(input.repo.trim())) errors.push('Repository name is invalid.');
  const display = validateCodespaceDisplayName(input.displayName);
  if (display) errors.push(display);
  const idle = validateIdleTimeout(input.idleTimeoutMinutes);
  if (idle) errors.push(idle);
  const retention = validateRetention(input.retentionPeriodMinutes);
  if (retention) errors.push(retention);
  if (input.devcontainerPath && !input.devcontainerPath.endsWith('devcontainer.json')) {
    errors.push('Devcontainer path must point at a devcontainer.json file.');
  }
  return errors;
}

/** "owner/repo" typed in the create form, or null. */
export function parseOwnerRepo(text: string): { owner: string; repo: string } | null {
  const match = text.trim().match(/^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/);
  if (!match) return null;
  return { owner: match[1] as string, repo: match[2] as string };
}

export function copilotPlanLabel(plan: string | null | undefined): string {
  const labels: Record<string, string> = {
    business: 'Copilot Business',
    enterprise: 'Copilot Enterprise',
    individual: 'Copilot Individual',
    free: 'Copilot Free',
  };
  return plan ? (labels[plan] ?? plan) : 'No Copilot plan';
}

export function copilotPolicyLabel(policy: string | null | undefined): string {
  const labels: Record<string, string> = {
    allow: 'Allowed',
    block: 'Blocked',
    unconfigured: 'Not configured',
    assign_all: 'Assign to all members',
    assign_selected: 'Assign to selected members',
    disabled: 'Disabled',
  };
  return policy ? (labels[policy] ?? policy) : 'Not configured';
}

export interface CopilotSeatSummary {
  total: number;
  active: number;
  inactive: number;
  pendingCancellation: number;
}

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

export function validateCopilotUsernames(usernames: string[]): string | null {
  const cleaned = usernames.map((name) => name.trim()).filter(Boolean);
  if (!cleaned.length) return 'At least one username is required.';
  if (cleaned.length > 100) return 'At most 100 usernames per request.';
  const invalid = cleaned.find((name) => !/^[A-Za-z0-9-]+$/.test(name));
  return invalid ? `"${invalid}" is not a valid GitHub login.` : null;
}
