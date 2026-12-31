const PLAN_KEYS: Record<string, string> = {
  business: 'planBusiness',
  enterprise: 'planEnterprise',
  individual: 'planIndividual',
  free: 'planFree',
};

/** Localise a Copilot plan; unknown values pass through raw. */
export function copilotPlanLabel(
  t: (key: string) => string,
  plan: string | null | undefined,
): string {
  if (!plan) return t('repository.copilot.planNone');
  const key = PLAN_KEYS[plan];
  return key ? t(`repository.copilot.${key}`) : plan;
}
