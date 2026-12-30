/** Whether a recovery snapshot should be offered on open. */
export function cadRecoveryOffer(
  snapshotAt: string | null,
  designUpdatedAt: string,
): { offer: boolean; reason: string } {
  if (!snapshotAt) return { offer: false, reason: 'no recovery snapshot' };
  if (snapshotAt > designUpdatedAt) {
    return { offer: true, reason: 'recovery snapshot is newer than the last save' };
  }
  return { offer: false, reason: 'last save is newer than the recovery snapshot' };
}
