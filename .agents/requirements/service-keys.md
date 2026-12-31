# Per-user service keys in Keychain — contract <!-- req:service-keys-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. Implemented for AI provider, AcoustID, Last.fm/ListenBrainz/Libre.fm scrobbling and OpenSubtitles; the catalogue is the general mechanism other services join by adding one entry. <!-- req:service-keys-0002 -->

## Mechanism <!-- req:service-keys-0003 -->

- `service_keys` table (`packages/client/src/db/tables/service-keys.ts`): one row per <!-- req:service-keys-0004 -->
  (account, service), UUIDv7 id, owner-scoped with cascade delete.
  `value_encrypted` is AES-256-GCM ciphertext (the shared
  `encryptPassword` helper, same custody as GitHub connection tokens);
  `hint` is the last four characters for display; `config` is jsonb
  for non-secret per-service options (AI provider, base URL, default
  model). Plaintext exists only in server memory at call time: no
  procedure returns it, it never reaches the client bundle, logs, or
  chat. `.env` keeps server secrets only; a server-wide env key stays
  a fallback only where the service is a host-level lookup (AcoustID),
  never for an account credential such as OpenSubtitles.
- Catalogue + validation: `packages/client/src/lib/service-keys/` — service ids, <!-- req:service-keys-0005 -->
  value normalisation (trimmed, no whitespace, bounded length), hint
  masking, AI provider presets and base-URL validation (https, or
  http on loopback for a local gateway).
- API: `keychain.serviceKeys.list|set|remove` <!-- req:service-keys-0006 -->
  (`packages/server/src/keychain/service-key-procedures.ts`). List returns
  status only (configured, hint, config, updated-at). The `keychain.`
  prefix makes every procedure MCP-gated (two-step confirmation).
  Server consumers call `getServiceKey(userId, service)`
  (`packages/server/src/keychain/get-service-key.ts`), which decrypts or
  returns null.
- UI: Keychain panel → Service keys. Each service card shows status, <!-- req:service-keys-0007 -->
  a password field with inline validation, save/replace and remove;
  the AI card adds provider, base-URL (custom provider) and default
  model fields. Saving never echoes the key back.

## Consumers <!-- req:service-keys-0008 -->

- AI provider (`ai-provider`): `resolveAiProvider(userId)` <!-- req:service-keys-0009 -->
  (`packages/server/src/agent/resolve-ai-provider.ts`) returns the account's
  own OpenAI-compatible endpoint + key when configured, else the
  LiteLLM gateway with its master key. Agent chat and inline assist
  share it; the gateway preflight runs only on the gateway route, and
  the account's default model fills in when no model is chosen.
- AcoustID (`acoustid`): `music.identifyTrack` fingerprints a <!-- req:service-keys-0010 -->
  server-resident track with Chromaprint `fpcalc`
  (`DOCKFLOW_FPCALC` overrides the binary), then looks the fingerprint
  up at AcoustID with the account key (env `ACOUSTID_API_KEY`
  fallback). Missing key, missing binary and non-server tracks are
  named errors with the fix, never silent empty results. The Music
  metadata view surfaces matches with scores; applying one stays the
  existing auto-tag flow.

- Scrobbling (`lastfm`, `listenbrainz`, `librefm`): config carries <!-- req:service-keys-0011 -->
  username, API key (audioscrobbler), optional instance base URL and
  per-service enable; the encrypted value carries the ListenBrainz
  token or the audioscrobbler shared secret + session key. Last.fm/
  Libre.fm connect through the web-auth token flow
  (`keychain.serviceKeys.scrobbleAuthStart|Finish`: signed
  auth.getToken → authorise → auth.getSession stores the session key
  and username). `music.recordPlay` submits each recorded play via
  `submitScrobbles` (`packages/server/src/scrobble/`) unless
  `music.scrobble` is off; per-service submitted/skipped/failed
  results ride the response, private listening never scrobbles, and
  `.env` holds no scrobble keys.

- OpenSubtitles (`opensubtitles`): config carries the account <!-- req:service-keys-0012 -->
  username; the encrypted value carries the API key plus the account
  password (search needs the key, download logs in with username +
  password). Replacing the key keeps the saved password unless a new
  one is saved. `video.subtitleSearch|subtitleDownload` resolve the
  account's own key only — there is no `OPENSUBTITLES_*` env credential,
  so one account's key, quota and download allowance are never spent by
  another — the Video → Subtitles fields edit the same Keychain row
  through the same credential validation, and a legacy plaintext
  provider file migrates into the encrypted row on first read and is
  deleted (Keychain save/remove delete it too, so a removed key cannot
  resurrect from plaintext). `keychain.serviceKeys.test` live-checks
  the saved key/account and reports status only.

## GitHub PAT sign-in <!-- req:service-keys-0013 -->

`githubAuth.connectPat` is the third GitHub sign-in option beside the <!-- req:service-keys-0014 -->
gh device flow and the own-OAuth-app flow: the pasted token is
validated for shape, confirmed against `GET /user` on the chosen host
(github.com or GHES), and stored encrypted in `github_connections`
with `auth_method = 'pat'` exactly like a device-flow token. The
connect dialog offers device code or personal access token, links to
the host's token-creation page with the scopes Dockflow uses, and
shows inline validation. Disconnect is unchanged.
