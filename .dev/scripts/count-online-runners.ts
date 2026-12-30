/** Pure count: online instances in the desktop runner pool. */
export function countOnlineRunners(statuses: string[]): number {
  return statuses.filter((status) => status === 'online').length;
}
