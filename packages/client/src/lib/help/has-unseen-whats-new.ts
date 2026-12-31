/** Date-only unseen check for shell surfaces that must not import the corpus. */
export function hasUnseenWhatsNew(latestDate: string, seenDate: string | null): boolean {
  return Boolean(seenDate && /^\d{4}-\d{2}-\d{2}$/.test(seenDate) && latestDate > seenDate);
}
