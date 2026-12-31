# streaming caps, one SSRF guard, redirect credential policy <!-- req:streaming-caps-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:streaming-caps-0002 -->

## Contract <!-- req:streaming-caps-0003 -->

- `readBodyWithCap(stream, maxBytes)` (`packages/server/src/read-body-with-cap.ts`) <!-- req:streaming-caps-0004 -->
  reads a web stream chunk by chunk with a running counter, cancels the
  stream and throws `PayloadTooLargeError` the moment the cap is crossed.
  Bodies are capped **before** materialising, never after.
- `fetchUpstream(url, options)` (`packages/server/src/fetch-upstream.ts`) is the one <!-- req:streaming-caps-0005 -->
  server-side upstream fetch: manual redirects (≤10), every hop validated
  by the one SSRF guard (`assertUpstreamUrlAllowed`,
  `packages/server/src/upstream-url.ts`), response body read via `readBodyWithCap`,
  declared `content-length` over cap refused before reading, timeout +
  caller `AbortSignal` honoured. `followRedirects: false` returns the
  redirect response itself (status, `location` header, capped body) for
  `latest`-Location resolution without downloading the target.
  `fetchUpstreamStream(url, options)` shares the same core and hands
  the body stream to the caller (radio/podcast proxies, episode
  download); its `timeoutMs`/`signal` bound the whole transfer, so
  unbounded streams pass only the caller's signal. No other server
  source fetches directly — bare `fetch(`, `Bun.fetch`,
  `http(s).get/request` and third-party HTTP clients are held at zero
  outside the fetcher by `.dev/tests/unit/upstream-fetch-gate.test.ts`.
- Redirect credential policy: `Authorization`, `Cookie` and embedded URL <!-- req:streaming-caps-0006 -->
  credentials are sent only to the origin they were issued for. A hop that
  changes origin — or downgrades https→http — drops them. Same-origin hops
  keep them. Fixed-host API calls (provider APIs, GitHub identity, HIBP,
  LiteLLM models, the Tailscale binary download, the gnudb CDDB lookup,
  the GitHub social-preview image) go through the same fetcher with
  public-only SSRF policy where the host is public; LAN/loopback
  surfaces (webhook hooks, DLNA/SOAP renderers, host-gated stream
  sources, a loopback gateway) use the shared fetcher's
  `allowPrivateNetwork`/`allowLoopback` policy, with metadata and
  link-local blocked under every policy.
- SSRF guard classifies every embedded-IPv4 IPv6 form by its embedded <!-- req:streaming-caps-0007 -->
  address: IPv4-mapped, IPv4-compatible (`::a.b.c.d`), NAT64
  (`64:ff9b::/96` and local-use `64:ff9b:1::/48`), 6to4 (`2002::/16`),
  Teredo (`2001:0000::/32`, server and XORed client). Metadata/link-local
  stay blocked under every policy; loopback only with explicit opt-in.
- Request bodies are capped at the edge (`capRequestBody`, <!-- req:streaming-caps-0008 -->
  `packages/server/src/cap-request-body.ts`) before any handler parses them:
  auth 2 MB, chat 32 MB, tRPC 64 MB (document/pdf base64 uploads),
  browser transport 96 MB (64 MB upstream body, base64-encoded).
  Over-cap returns 413 without buffering the rest.
- Base64 uploads are length-checked before decoding <!-- req:streaming-caps-0009 -->
  (`decodeBase64WithCap`): encoded length over the decoded cap's bound is
  refused without allocating the decoded buffer.
- Clipboard: one item's combined text+html+image payload is capped <!-- req:streaming-caps-0010 -->
  (2 MB), and `clipboard.list` returns newest-first within an 8 MB byte
  budget (pinned first), so a list response is bounded regardless of
  history size.
- ACP: agent-requested terminal `outputByteLimit` is clamped to <!-- req:streaming-caps-0011 -->
  1 KB–4 MB; capture keeps a byte-counted tail (no quadratic re-encode);
  `fs/readTextFile` stats before reading and streams with cap; agent
  stdout lines are capped (8 MB) so a runaway agent cannot grow memory
  with one unterminated NDJSON line.

## Verification <!-- req:streaming-caps-0012 -->

`.dev/scripts/streaming-caps-smoke.ts`: stream cap cancels early, redirect <!-- req:streaming-caps-0013 -->
credential stripping (cross-origin, downgrade, same-origin keep), SSRF
embedded-IPv4 table under each policy, request-body cap, base64 cap,
clipboard combined cap, ACP limit clamp.
`.dev/tests/unit/upstream-fetch-gate.test.ts`: direct-fetch scanner over
server source, `followRedirects: false` vs default-follow behaviour and
the body cap, against a real local server.
