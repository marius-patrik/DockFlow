/** Slices claim outside PLAN; only the integrator batch updates it. */
export function planEditAllowed(changed: string[], integrator: boolean): boolean {
  return integrator || !changed.some((f) => f === '.agents/PLAN.md' || f === 'PLAN.md');
}
