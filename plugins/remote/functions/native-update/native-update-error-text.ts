/**
 * Human-readable text for a failed native update check/install.
 *
 * The Rust updater commands reject the Tauri invoke promise with a
 * plain string (the plugin error's Display text, e.g. a 404 on the
 * channel manifest or a signature mismatch), while frontend-side
 * failures arrive as Error objects. Both must reach the user
 * verbatim: a swallowed or generic "update failed" is how a broken
 * endpoint/version shipped unnoticed (2026-12-31, #1770/#1905).
 */
export function nativeUpdateErrorText(error: unknown): string {
  if (typeof error === 'string' && error.trim()) return error.trim();
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  if (error && typeof error === 'object') {
    const message = (error as Record<string, unknown>).message;
    if (typeof message === 'string' && message.trim()) return message.trim();
  }
  return String(error);
}
