/**
 * Registration/bootstrap failure with the detail the browser's generic
 * "ServiceWorker script evaluation failed" hides: which script, which
 * scope, and the underlying error name/message (or, when the SW itself
 * caught an importScripts failure, that script + cause). The panel
 * renders `message` verbatim.
 */
export class BrowserEngineError extends Error {
  readonly scriptUrl: string;
  readonly scope: string;
  readonly causeName: string;

  constructor(detail: { scriptUrl: string; scope: string; causeName: string; cause: string }) {
    super(
      `Browser engine service worker failed — script ${detail.scriptUrl}, ` +
        `scope ${detail.scope}: ${detail.causeName}: ${detail.cause}`,
    );
    this.name = 'BrowserEngineError';
    this.scriptUrl = detail.scriptUrl;
    this.scope = detail.scope;
    this.causeName = detail.causeName;
  }
}
