# Browser requirements (`browser`) <!-- req:browser-0001 -->

Status: partial (PRD §5.9); open gaps: buffered transport (no <!-- req:browser-0002 -->
streaming), blob URLs, and some download interception. A companion
browser extension is later direction. Panel id `browser` in the
`PANEL_IDS` registry (`packages/client/src/lib/layout/panel-ids.ts`).

## Purpose and scope <!-- req:browser-0003 -->

Browser is the in-app web browser: a Scramjet rewriting proxy with <!-- req:browser-0004 -->
native iframe rendering, per-page tabs, and the usual browsing
state, so web work happens inside the dockable shell.

## User-visible behaviour <!-- req:browser-0005 -->

- Per-page tabs, history, bookmarks, downloads, and session restore; <!-- req:browser-0006 -->
  private tabs; an ad/tracker blocklist; find, zoom, view-source,
  and devtools; popup-to-tab; PDF-to-Document handoff; clear-data.
- Navigation lives in the chrome: omnibar address entry and global <!-- req:browser-0007 -->
  toolbar browser contributions.
- Keychain autofill and `navigator.credentials` forwarding work <!-- req:browser-0008 -->
  through the browser/keychain trust boundary, with confirmation
  before every secret release.
- Stated hard limits, explained in-product where met: Widevine DRM, <!-- req:browser-0009 -->
  antibot defences against the server's network identity, and
  hardware-attestation sites.

## API, data, and persistence <!-- req:browser-0010 -->

- Server procedures: the `browser` tRPC router, plus the auth-gated <!-- req:browser-0011 -->
  proxy transport and fetch routes; proxying runs on the server.
  Router procedures project as MCP tools.
- History, bookmarks, downloads, and session persist per account in <!-- req:browser-0012 -->
  Postgres (`browser_history`, `browser_sessions`, and companion
  tables) and local storage. Private tabs are session-only and stay
  out of persisted history and session rows.

## Configuration <!-- req:browser-0013 -->

Preferences → Browser: `browser.*` (homepage, search engine, <!-- req:browser-0014 -->
default zoom, ad block, bookmarks bar, download shelf, load
progress, PDF handoff, private banner, session restore, keychain
autofill, local-network access).

## Invariants and security <!-- req:browser-0015 -->

- The proxy refuses loopback and metadata addresses, with per-hop <!-- req:browser-0016 -->
  redirect checks through the shared upstream guard; transport and
  fetch routes are auth-gated.
- Proxied documents render in a sandboxed iframe; sensitive <!-- req:browser-0017 -->
  permissions (camera, microphone, geolocation, clipboard, payment,
  public-key credentials) stay default-denied at that boundary.
- Secret release follows the trust-boundary contract: registered- <!-- req:browser-0018 -->
  frame source binding, panel-read page identity, host validation,
  confirmation, and origin-pinned responses.

## Verification <!-- req:browser-0019 -->

`.dev/scripts/browser-smoke.ts`, `.dev/scripts/keychain-bridge-smoke.ts`, <!-- req:browser-0020 -->
`.dev/scripts/security-smoke.ts`, and `bun run verify`; UI changes carry
PR screenshots of the live client.

## Links <!-- req:browser-0021 -->

- [PRD §5.9](../PRD.md) <!-- req:browser-0022 -->
- Contracts: [browser/keychain trust boundary](browser-keychain-trust-boundary.md), <!-- req:browser-0023 -->
  [streaming caps](../requirements/streaming-caps.md)
- Decisions: [0014 Scramjet browser, deferred extension](../decisions/0014-scramjet-browser-deferred-extension.md), <!-- req:browser-0024 -->
  [0015 keychain crypto and virtual authenticator](../decisions/0015-keychain-client-crypto-virtual-authenticator.md),
  [0017 server processing](../decisions/0017-server-processing-client-frontend.md)
