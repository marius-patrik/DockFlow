export function copilotPlanLabel(plan: string | null | undefined): string {
  const labels: Record<string, string> = {
    business: 'Copilot Business',
    enterprise: 'Copilot Enterprise',
    individual: 'Copilot Individual',
    free: 'Copilot Free',
  };
  return plan ? (labels[plan] ?? plan) : 'No Copilot plan';
}
