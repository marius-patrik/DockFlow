/**
 * Browser panel server: wisp websocket, scramjet asset serving, the
 * server-mediated fetch/WebSocket transport, download-to-workspace, and
 * the `browserRouter` tRPC router (history/bookmarks/downloads/session).
 *
 * Why a server-mediated transport instead of libcurl/epoxy-over-wisp:
 * @mercuryworkshop/scramjet@2.1 is core only — the controller and the
 * TLS-capable transports (@mercuryworkshop/libcurl-transport /
 * epoxy-transport) are separate packages that are NOT installed, and
 * bare-mux likewise needs a transport module. Without one, a browser
 * cannot speak TLS over a wisp TCP stream. So the ProxyTransport the
 * scramjet client/SW use (public/scramjet/transport.js) calls this
 * server, which fetches upstream with Bun fetch / WebSocket. The wisp
 * endpoint below is fully implemented and auth-gated so a libcurl/epoxy
 * transport can be dropped in later without server changes.
 *
 * Wiring (see /tmp/browser-integration.md): in src/server/index.ts call
 * handleBrowserRequest() before the tRPC branch, extend SocketData with
 * BrowserSocketData, and delegate websocket open/message/close for
 * kind 'browser-wisp' | 'browser-ws' to browserWebSocketHandlers.
 */

// Split one-function-per-file into src/server/browser/ (code-quality
// slice, docs/CODE-QUALITY.md); this path remains the migration barrel
// re-exporting the same public API, so importers are untouched.
export { assertUpstreamAllowed } from './browser/assert-upstream-allowed';
export { browserAssetPaths } from './browser/browser-assets';
export { browserRouter } from './browser/browser-router';
export type { BrowserSocketData } from './browser/browser-socket-data';
export { browserWebSocketHandlers } from './browser/browser-websocket-handlers';
export { downloadToWorkspace } from './browser/download-to-workspace';
export { BROWSER_DOWNLOADS_DIR } from './browser/downloads-dir';
export { filenameFromUrl } from './browser/filename-from-url';
export {
  type BrowserRequestContext,
  handleBrowserRequest,
} from './browser/handle-browser-request';
export { resolveDownloadPath } from './browser/resolve-download-path';
export { safeDownloadFilename } from './browser/safe-download-filename';
export { type UpstreamFetchResult, upstreamFetch } from './browser/upstream-fetch';
