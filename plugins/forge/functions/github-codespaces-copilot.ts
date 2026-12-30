export interface CodespaceMachine {
  name: string;
  displayName: string;
  cpus: number;
  memoryGb: number;
  storageGb: number;
}

/** GitHub bounds: idle timeout 5 min–4 h; retention 0–30 days in minutes. */
export const IDLE_TIMEOUT_MIN = 5;

export const IDLE_TIMEOUT_MAX = 240;

export const RETENTION_MAX_MINUTES = 43_200;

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

export interface CopilotSeatSummary {
  total: number;
  active: number;
  inactive: number;
  pendingCancellation: number;
}

export {
  codespaceCanStart,
  codespaceCanStop,
  machineLabel,
  parseOwnerRepo,
  summarizeCopilotSeats,
  validateCodespaceSecretName,
} from '@dockflow/lib/github-codespaces-copilot';
