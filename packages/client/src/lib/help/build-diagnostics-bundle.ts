import { APP_VERSION } from './app-version';
import type { DiagnosticsBundle, DiagnosticsInput } from './diagnostics-bundle';
import { redactDiagnosticsText } from './redact-diagnostics-text';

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
