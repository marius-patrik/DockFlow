/** Privacy indicators (§21): visible at a glance, derived from state. */
export interface PrivacyState {
  privateTab: boolean;
  vaultUnlocked: boolean;
  agentRunning: boolean;
  syncPaused: boolean;
}

export interface PrivacyIndicator {
  id: keyof PrivacyState;
  labelKey: string;
  tone: 'info' | 'warning';
}

export function privacyIndicators(state: PrivacyState): PrivacyIndicator[] {
  const out: PrivacyIndicator[] = [];
  if (state.privateTab)
    out.push({ id: 'privateTab', labelKey: 'trust.indicator.privateTab', tone: 'info' });
  if (state.vaultUnlocked)
    out.push({ id: 'vaultUnlocked', labelKey: 'trust.indicator.vaultUnlocked', tone: 'warning' });
  if (state.agentRunning)
    out.push({ id: 'agentRunning', labelKey: 'trust.indicator.agentRunning', tone: 'info' });
  if (state.syncPaused)
    out.push({ id: 'syncPaused', labelKey: 'trust.indicator.syncPaused', tone: 'warning' });
  return out;
}
