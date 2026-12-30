import { POLICY_KEYS } from './codespaces-copilot';

/** Localise a Copilot policy value; unknown values pass through raw. */
export function copilotPolicyLabel(
  t: (key: string) => string,
  policy: string | null | undefined,
): string {
  if (!policy) return t('repository.copilot.policyNotConfigured');
  const key = POLICY_KEYS[policy];
  return key ? t(`repository.copilot.${key}`) : policy;
}
