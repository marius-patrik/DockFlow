export function hotExitEnabled(value: unknown): boolean {
  return value === 'onExit' || value === 'onExitAndWindowClose';
}
