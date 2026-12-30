# Browser requirements (`browser`)

Status: partial (PRD §5.9); open gaps: buffered transport (no
streaming), blob URLs, and some download interception. A companion
browser extension is later direction. Panel id `browser` in the
`PANEL_IDS` registry (`packages/client/src/lib/layout/panel-ids.ts`).

## Purpose and scope

Browser is the in-app web browser: a Scramjet rewriting proxy with
native iframe rendering, per-page tabs, and the usual browsing
state, so web work happens inside the dockable shell.

## User-visible behaviour

- Per-page tabs, history, bookmarks, downloads, and session restore;
  private tabs; an ad/tracker blocklist; find, zoom, view-source,
  and devtools; popup-to-tab; PDF-to-Document handoff; clear-data.
- Navigation lives in the chrome: omnibar address entry and global
  toolbar browser contributions.
- Keychain autofill and `navigator.credentials` forwarding work
  through the browser/keychain trust boundary, with confirmation
  before every secret release.
- Stated hard limits, explained in-product where met: Widevine DRM,
  antibot defences against the server's network identity, and
  hardware-attestation sites.

## API, data, and persistence

- Server procedures: the `browser` tRPC router, plus the auth-gated
  proxy transport and fetch routes; proxying runs on the server.
  Router procedures project as MCP tools.
- History, bookmarks, downloads, and session persist per account in
  Postgres (`browser_history`, `browser_sessions`, and companion
  tables) and local storage. Private tabs are session-only and stay
  out of persisted history and session rows.

## Configuration

Preferences → Browser: `browser.*` (homepage, search engine,
default zoom, ad block, bookmarks bar, download shelf, load
progress, PDF handoff, private banner, session restore, keychain
autofill, local-network access).

## Invariants and security

- The proxy refuses loopback and metadata addresses, with per-hop
  redirect checks through the shared upstream guard; transport and
  fetch routes are auth-gated.
- Proxied documents render in a sandboxed iframe; sensitive
  permissions (camera, microphone, geolocation, clipboard, payment,
  public-key credentials) stay default-denied at that boundary.
- Secret release follows the trust-boundary contract: registered-
  frame source binding, panel-read page identity, host validation,
  confirmation, and origin-pinned responses.

## Verification

`.dev/scripts/browser-smoke.ts`, `.dev/scripts/keychain-bridge-smoke.ts`,
`.dev/scripts/security-smoke.ts`, and `bun run verify`; UI changes carry
PR screenshots of the live client.

## Links

- [PRD §5.9](../../PRD.md)
- Plans: [browser/keychain trust boundary](../plans/browser-keychain-trust-boundary.md),
  [streaming caps](../requirements/streaming-caps.md)
- Decisions: [0014 Scramjet browser, deferred extension](../decisions/0014-scramjet-browser-deferred-extension.md),
  [0015 keychain crypto and virtual authenticator](../decisions/0015-keychain-client-crypto-virtual-authenticator.md),
  [0017 server processing](../decisions/0017-server-processing-client-frontend.md)
