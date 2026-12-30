export function isOtherPanelScoped(whenClause: string | undefined): boolean {
  if (!whenClause) return false;
  const match = /activePanelId\s*==\s*'([^']+)'/.exec(whenClause);
  return match !== null && match[1] !== 'video';
}
