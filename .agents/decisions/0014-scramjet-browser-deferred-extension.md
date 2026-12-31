# ADR-0014: Scramjet proxy browser; companion extension deferred

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

Browser tab must render real sites in native iframes, 'perfect', no engine fallback, no Electron. Plain iframes are blocked by X-Frame-Options/CSP on most sites; DRM (Widevine CDM attestation, origin-bound licences) and antibot (VM IP/TLS fingerprint) are hard walls for any proxy.

## Decision

Scramjet rewriting proxy (core-only 2.1, so minimal controller + server-mediated transport built; auth-gated wisp endpoint implemented for a future TLS transport), native iframe rendering, history/bookmarks/downloads/session persisted, private tabs, blocklist, keychain bridge. Companion extension (strips frame-blocking headers in the user's real browser → real-origin iframes, DRM/passkeys/antibot native) agreed as the unlock, then deferred by the maintainer: 'defer the extension for now well build it later tho full thing otherwise'. Detection stub only.

## Consequences

Most sites work in-tab; DRM/antibot/hardware-attestation sites refuse (accepted, explained). Transport buffers bodies (64 MB cap, no streaming); blob URLs and Content-Disposition downloads are gaps.
