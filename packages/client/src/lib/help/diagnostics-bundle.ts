import { APP_VERSION } from './app-version';

export interface DiagnosticsInput {
  userAgent: string;
  language: string;
  online: boolean;
  viewportWidth: number;
  viewportHeight: number;
  activePanelId: string | null;
  openPanelCount: number;
  note?: string;
}

export interface DiagnosticsBundle {
  app: 'dockflow';
  version: string;
  generatedAt: string;
  userAgent: string;
  language: string;
  online: boolean;
  viewport: { width: number; height: number };
  activePanelId: string | null;
  openPanelCount: number;
  note: string;
}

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

/**
 * Redacted diagnostics for Report a problem (§16 P0): environment and
 * surface state only — no account identity, file paths, settings
 * values or tokens ever enter the bundle.
 */
export function buildDiagnosticsBundle(
  input: DiagnosticsInput,
  now: Date = new Date(),
): DiagnosticsBundle {
  return {
    app: 'dockflow',
    version: APP_VERSION,
    generatedAt: now.toISOString(),
    userAgent: redactDiagnosticsText(input.userAgent),
    language: input.language,
    online: input.online,
    viewport: { width: input.viewportWidth, height: input.viewportHeight },
    activePanelId: input.activePanelId,
    openPanelCount: input.openPanelCount,
    note: redactDiagnosticsText(input.note ?? ''),
  };
}
