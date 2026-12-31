import { COPILOT_REVIEWER_LOGIN } from '@dockflow/lib/github-review-threads';

export function isCopilotReviewer(login: string | null | undefined): boolean {
  return login === COPILOT_REVIEWER_LOGIN || login === 'copilot-pull-request-reviewer';
}
