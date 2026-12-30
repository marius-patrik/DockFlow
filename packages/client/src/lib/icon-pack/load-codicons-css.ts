import { reportCaughtError } from '@/lib/caught-error/report-caught-error';

let codiconsCssLoaded = false;

/** Load the codicons font CSS once; no-op after the first call. */
export function loadCodiconsCss(): void {
  if (codiconsCssLoaded) return;
  codiconsCssLoaded = true;
  void import('@vscode/codicons/dist/codicon.css').catch((error) => {
    reportCaughtError('load codicons css', error);
    return undefined;
  });
}
