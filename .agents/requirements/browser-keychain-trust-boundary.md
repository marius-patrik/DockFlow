# Browser / keychain trust boundary <!-- req:browser-keychain-trust-boundary-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:browser-keychain-trust-boundary-0002 -->
parity state and open clauses live in the owning requirements
checklists ([browser.md](browser.md), [keychain.md](keychain.md),
[security.md](security.md)). The companion browser extension is
future work tracked as a GitHub issue (ADR-0014); the bridge
contract below is the boundary for every secret release until it
lands. Positive contract: this document states what the system does.

## Model <!-- req:browser-keychain-trust-boundary-0003 -->

- Proxied documents render in a Browser-panel iframe under the app origin <!-- req:browser-keychain-trust-boundary-0004 -->
  (`/scramjet/…`, Scramjet service-worker scope). The iframe carries
  `sandbox="allow-scripts allow-same-origin allow-forms allow-popups
  allow-downloads"` and `allow="autoplay; fullscreen"`. Sensitive
  permissions (camera, microphone, geolocation, clipboard-read/write,
  payment, publickey-credentials, pointer-lock, presentation, modals)
  stay default-denied at the iframe boundary.
- The companion extension (deferred, ADR-0014) provides real-origin <!-- req:browser-keychain-trust-boundary-0005 -->
  isolation when it lands; until then the bridge contract below is the
  boundary for every secret release.

## Frame registry contract (`packages/client/src/lib/browser-frame-registry.ts`) <!-- req:browser-keychain-trust-boundary-0006 -->

- Each Browser panel registers its iframe with a getter for the panel's <!-- req:browser-keychain-trust-boundary-0007 -->
  current navigated URL (`registerBrowserFrame(tabId, iframe, getUrl)`).
- `findBrowserFrameBySource(source)` resolves a `MessageEvent.source` <!-- req:browser-keychain-trust-boundary-0008 -->
  to exactly one registered frame or `null`.
- The panel-known URL is the authoritative page identity. Payload <!-- req:browser-keychain-trust-boundary-0009 -->
  `url`/`origin`/`host` fields from the page are advisory and get
  replaced by registry values before any validation or release.

## Bridge contract (`packages/client/src/lib/browser-bridge.ts`, `packages/client/assets/scramjet/inject.js`) <!-- req:browser-keychain-trust-boundary-0010 -->

- Command ids are `crypto.randomUUID()` values. <!-- req:browser-keychain-trust-boundary-0011 -->
- Command results resolve only when `event.origin === location.origin` <!-- req:browser-keychain-trust-boundary-0012 -->
  and `event.source` is the exact iframe the command was sent to.
- Page events dispatch only for the subscribed iframe's window and the <!-- req:browser-keychain-trust-boundary-0013 -->
  app origin.
- Every `postMessage` names an explicit target origin (the app origin, <!-- req:browser-keychain-trust-boundary-0014 -->
  captured in inject.js before Scramjet hooks `location`). Secrets
  travel only through the same-origin document dispatch or an
  origin-pinned `postMessage`.

## Keychain bridge contract (`packages/client/src/components/keychain/KeychainBridgeHost.tsx`) <!-- req:browser-keychain-trust-boundary-0015 -->

- The host mounts once in the shell (lazy chunk) and owns every <!-- req:browser-keychain-trust-boundary-0016 -->
  page→vault request: legacy `dockflow-keychain` postMessages and
  Browser-panel `credentials-request` relays.
- A request proceeds only when all of these hold: <!-- req:browser-keychain-trust-boundary-0017 -->
  1. `event.origin === location.origin` and `event.source` resolves in <!-- req:browser-keychain-trust-boundary-0018 -->
     the frame registry (legacy protocol), or the relay carries a
     registered iframe (credentials protocol).
  2. The registry URL parses as `https:` (or `http:` on localhost). <!-- req:browser-keychain-trust-boundary-0019 -->
  3. The request shape validates (kind, string fields, bounded sizes). <!-- req:browser-keychain-trust-boundary-0020 -->
  4. Passkey: `rpId` equals the page host or a registrable-domain <!-- req:browser-keychain-trust-boundary-0021 -->
     suffix of it, and `rpId` is itself registrable (never a public
     suffix). `clientDataJSON.origin` is the registry origin.
  5. Autofill: the item's URL host equals the page host or is a parent <!-- req:browser-keychain-trust-boundary-0022 -->
     domain of it, and the item host is registrable (never a public
     suffix such as `github.io`).
  6. The vault is unlocked and the user confirms the release in a <!-- req:browser-keychain-trust-boundary-0023 -->
     dialog naming the site (passkey, autofill secret release,
     save-login).
- Responses post to the requesting frame with <!-- req:browser-keychain-trust-boundary-0024 -->
  `targetOrigin: location.origin`.
- Host matching (`packages/client/src/lib/keychain-autofill.ts`): exact host, or page <!-- req:browser-keychain-trust-boundary-0025 -->
  host is a subdomain of the item host. Sibling subdomains and reverse
  subdomain relations stay unmatched. Hosts normalise through `URL`
  (IDNA, case, trailing dot). The public-suffix set covers common
  two-level suffixes and private hosting suffixes (`github.io`,
  `netlify.app`, `vercel.app`, `pages.dev`, …).

## Verification <!-- req:browser-keychain-trust-boundary-0026 -->

- `.dev/scripts/keychain-bridge-smoke.ts` covers host matching, rpId <!-- req:browser-keychain-trust-boundary-0027 -->
  validation, public suffixes, normalisation, and message-shape
  validation.
- `.dev/scripts/keychain-smoke.ts` keeps covering the authenticator. <!-- req:browser-keychain-trust-boundary-0028 -->

## Boundary notes <!-- req:browser-keychain-trust-boundary-0029 -->

- Proxied pages share the app origin (Scramjet SW scope), so page script <!-- req:browser-keychain-trust-boundary-0030 -->
  runs with same-origin reach; the confirmation dialog naming the site
  is the release gate, and the companion extension provides real-origin
  isolation when it lands.
- Page identity reads the iframe's proxied location panel-side; a page <!-- req:browser-keychain-trust-boundary-0031 -->
  rewriting its own history path changes that reading, and the
  confirmation dialog shows the resulting host before any release.
