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
