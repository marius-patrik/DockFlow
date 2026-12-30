import { BROWSER_SW_PATH, BROWSER_SW_SCOPE } from '../browser-url';
import { BrowserEngineError } from './browser-engine-error';

export function makeBrowserEngineError(causeName: string, cause: string): BrowserEngineError {
  return new BrowserEngineError({
    scriptUrl: new URL(BROWSER_SW_PATH, window.location.origin).href,
    scope: new URL(BROWSER_SW_SCOPE, window.location.origin).href,
    causeName,
    cause,
  });
}
