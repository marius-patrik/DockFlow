/**
 * Strip anything identifying from free text before it leaves the app:
 * emails, bearer tokens, long secret-looking strings, home paths.
 */
export function redactDiagnosticsText(text: string): string {
  return text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [token]')
    .replace(/\b(?:sk|ghp|github_pat|xox[baprs])[-_][A-Za-z0-9-_]{8,}\b/g, '[token]')
    .replace(/\b[A-Fa-f0-9]{32,}\b/g, '[secret]')
    .replace(/\b[A-Za-z0-9+/]{40,}={0,2}\b/g, '[secret]')
    .replace(/(?:\/home|\/Users)\/[^/\s]+/g, '~')
    .replace(/[A-Za-z]:\\Users\\[^\\\s]+/g, '~');
}
