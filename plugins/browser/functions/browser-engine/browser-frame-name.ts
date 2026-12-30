/**
 * Name for the proxied-page iframe. Scramjet core reads
 * `window.frameElement.name` inside the proxied document
 * (meta.topFrameName / parentFrameName) and rewrites `_top`/`_parent`
 * targets to it, so navigation stays in this frame instead of escaping
 * to the Dockflow shell. An unnamed iframe makes core log
 * "YOU NEED TO USE `new ScramjetFrame()`! DIRECT IFRAMES WILL NOT WORK"
 * and returns null frame names — the controller package's
 * ScramjetFrame exists largely to set this name; our custom controller
 * (packages/client/assets/scramjet/sw.js) needs the same wiring. Must be non-empty and
 * unique per browser tab so `_top` resolves to the right frame.
 */
export function browserFrameName(tabId: string): string {
  const safe = tabId.replace(/[^a-zA-Z0-9_-]/g, '-');
  return `dockflow-browser-${safe || 'main'}`;
}
