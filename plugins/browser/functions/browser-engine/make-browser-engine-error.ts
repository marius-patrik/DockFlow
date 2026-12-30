import { BROWSER_SW_PATH, BROWSER_SW_SCOPE } from '@dockflow/plugin-browser/functions/browser-url';
import { BrowserEngineError } from '@dockflow/plugin-browser/functions/browser-engine/browser-engine-error';

export function makeBrowserEngineError(causeName: string, cause: string): BrowserEngineError {
  return new BrowserEngineError({
    scriptUrl: new URL(BROWSER_SW_PATH, window.location.origin).href,
    scope: new URL(BROWSER_SW_SCOPE, window.location.origin).href,
    causeName,
    cause,
  });
}
