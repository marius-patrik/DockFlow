/**
 * Badge state after a Help section opens (UX §16, TODO row 51):
 * opening What's new marks entries seen, so the Help-menu badge
 * clears in the same session; any other section leaves it as is.
 */
export function whatsNewBadgeAfterHelpOpen(unseen: boolean, section: string): boolean {
  return section === 'whats-new' ? false : unseen;
}
