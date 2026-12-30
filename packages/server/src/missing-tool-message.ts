import { DocumentToolError } from './document-tools';

/**
 * Missing converter binary (pandoc/typst not installed on this host)
 * is an expected unavailable state, not a request failure: routers
 * answer it as a typed `unavailable` result so document open /
 * mode-switch / live-preview paths never log a 412 per attempt.
 * Other tool failures (bad input, timeout, too-large) stay errors.
 */
export function missingToolMessage(error: unknown): string | null {
  return error instanceof DocumentToolError && error.code === 'missing' ? error.message : null;
}
