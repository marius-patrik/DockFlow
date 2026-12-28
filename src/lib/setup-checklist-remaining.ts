/**
 * Setup badge count: checklist steps remaining, using the exact
 * done-logic the checklist renders (visited locally, or the matching
 * server setup item is ok). Server items with no checklist step
 * (browser, vault, backup, social sign-in) never badge — a finished
 * checklist means no badge.
 */
const STEP_SERVER_ITEM: Record<string, string> = {
  account: 'account',
  github: 'github',
  ai: 'agent',
};

export const SETUP_CHECKLIST_STEPS = ['account', 'profile', 'github', 'ai', 'first'] as const;

export function setupChecklistRemaining(
  localDone: readonly string[],
  serverItems: readonly { id: string; state: string }[],
): number {
  return SETUP_CHECKLIST_STEPS.filter((step) => {
    if (localDone.includes(step)) return false;
    const serverId = STEP_SERVER_ITEM[step];
    if (!serverId) return true;
    return serverItems.find((item) => item.id === serverId)?.state !== 'ok';
  }).length;
}
