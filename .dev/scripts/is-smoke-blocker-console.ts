import { IGNORED_ERROR } from './client-smoke-plan';
import { isSmokeBlockerError } from './is-smoke-blocker-error';

/** Third-party console warnings that are not Dockflow defects. App
 * warnings block: a warning the app emits is an error it chose not
 * to throw, and the no-client-errors gate counts it. */
const IGNORED_WARNING =
  /GL Driver Message|WebGPU is not available|No available adapters|robustness level be specified|ResizeObserver loop|\[HMR\]|\[vite\]|rsbuild.*hmr|extension|React DevTools|Download the React DevTools|source ?map|Monaco.*deprecated|deprecated.*Monaco/i;

export function isSmokeBlockerConsole(type: string, text: string): boolean {
  if (type === 'error') return isSmokeBlockerError(text);
  if (type === 'warning') return !IGNORED_WARNING.test(text) && !IGNORED_ERROR.test(text);
  return false;
}
