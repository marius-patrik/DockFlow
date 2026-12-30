import type { CreateCodespaceInput } from '@dockflow/lib/github-codespaces-copilot';
import { validateCodespaceDisplayName } from './validate-codespace-display-name';
import { validateIdleTimeout } from './validate-idle-timeout';
import { validateRetention } from './validate-retention';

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
