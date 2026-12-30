export const isPlanPath = (p: string) =>
  ['.agents/PLAN.md', 'PLAN.md'].includes(p.replace(/^\.\//, ''));
