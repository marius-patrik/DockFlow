const POLICY_KEYS: Record<string, string> = {
  allow: 'policyAllowed',
  block: 'policyBlocked',
  unconfigured: 'policyNotConfigured',
  assign_all: 'policyAssignAll',
  assign_selected: 'policyAssignSelected',
  disabled: 'policyDisabled',
};

/** Localise a Copilot policy value; unknown values pass through raw. */
export function copilotPolicyLabel(
  t: (key: string) => string,
  policy: string | null | undefined,
): string {
  if (!policy) return t('repository.copilot.policyNotConfigured');
  const key = POLICY_KEYS[policy];
  return key ? t(`repository.copilot.${key}`) : policy;
}
