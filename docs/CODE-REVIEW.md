# Dockflow code review

- When: 2026-12-27 ~14:39–14:48 CET. Review of the actual code (not against
  requirements/PRD): correctness, races, error handling, leaks, type safety,
  duplication, complexity, naming, dead paths, perf, security smells, API
  design. Five parallel reviewers by area + quantitative scan. No fixes made.
- Scope: `src/` first-party only (excl. `components/{ui,hairline,react-bits}`):
  150 files, ~55,400 lines.
- **Churn warning:** 113 dirty files at start; parallel agents edited
  throughout. Several files were syntactically invalid mid-review
  (`browser-url.ts`, `browser-bridge.ts`, `keychain-passkey.ts`,
  `src/server/browser.ts` EOF, `files.ts` calling undefined `assertMutable`,
  `database.ts` internal-tables guard) — one-function-per-file splits and
  security fixes landing live. Line numbers are as-read and will drift;
  findings marked [churn] may already be fixed. Re-verify before acting.
- Quantitative: explicit `any` ×1 (excellent), `as` casts ×261 (clustered at
  trust boundaries), `@ts-ignore/expect-error` ×2, `biome-ignore` ×56,
  `console.log` ×1, empty catches ×0 (grep-level). Largest files:
  DatabasePanel 2,420 · DiagramVisualEditor 2,140 · DocumentPanel 1,738 ·
  PdfPanel 1,666 · lib/layout 1,641 · KeychainPanel 1,520 · i18n 1,481 ·
  server/db-drivers 1,368 · BrowserPanel 1,222 · SettingsPanel 1,091 ·
  diagram-model 1,078 · FlowPanel 1,073 · server/browser 963 ·
  shell-elements 936 · ChatPanel 878.

## Verdict in one paragraph

Type discipline and security *intent* are unusually good for a codebase this
young (1 `any`, owner-scoped queries everywhere, envelope crypto, SSRF guards
with honest residual-risk comments). The weak points are consistent across
areas: **(1) security boundaries that trust the client/page** (proxied pages
same-origin, keychain bridge unauthenticated, read-only SQL bypassable,
open registration + PTY), **(2) async state ownership** (unsequenced saves,
stale closures, account-switch races, lock races — the same bug shape in
~15 places), **(3) caps applied after materialising** (memory limits checked
post-buffer on server and client), and **(4) keystroke-path re-renders** in
the giant panels plus a shell that can remount itself on settings writes.
Fix the critical/high list before adding more surface.

## Critical

1. **Proxied pages are same-origin; sandbox does not isolate them.**
   `panels/BrowserPanel.tsx:1147` — proxied docs under app origin
   `/scramjet/…` with `sandbox="allow-scripts allow-same-origin …"` + broad
   `allow=` (camera/mic/geolocation/clipboard/payment/passkeys). Page JS can
   reach parent DOM/storage, remove its own sandbox, reload. Serve proxied
   content from a separate origin, or drop `allow-same-origin` and adapt
   bridge/storage; gate sensitive permissions per site, default-deny.
2. **Keychain bridge does not bind requests to origin/source/host.**
   `panels/KeychainPanel.tsx:102,564` — no `event.origin`/`event.source`
   check; trusts payload `host`/`rpId`/`origin`; `autofill-request` with an
   `itemId` returns password+TOTP with no host match or confirmation;
   passkey origin↔rpId correspondence never enforced. Any frame that can
   `postMessage` the app while unlocked is a credential-theft path. Validate
   schema, require known browser-panel iframe, derive host/origin from the
   navigated URL, enforce registrable-domain↔rpId, confirm autofill release.
   Same shape client-side: `lib/browser-bridge.ts:121,151` posts secrets to
   `'*'`, result listener checks neither source nor origin, ids predictable
   (`cmd-${++counter}`) — use `location.origin`, random ids, zod-validate.
3. **Read-only SQL mode is bypassable.** `server/db-drivers.ts:562,913` —
   simple-protocol/multi-statement: `commit; delete from "user";` ends the
   read-only transaction, rest autocommits. Defeats "engine-enforced
   read-only"; on the built-in connection any account can write auth tables.
   Reject multi-statement in read-only mode, or use a dedicated read-only
   DB role. Related [churn]: `database.ts:429` table-name guard can't guard
   raw SQL, and `database.showInternalTables` is settable via the generic
   settings router (`settings.ts:24`) — guard is cosmetic unless that key
   is server-protected.
4. **File API reads `data/gh/<user>/hosts.yml` (plaintext GitHub token).**
   `server/files.ts:213` — read/list don't forbid internal dirs; `.env` is
   protected, equally sensitive `data/`, `.git/config`, `.postgres-data/`
   are not. One denylist in `workspace-path.ts` shared by
   watcher/search/git (currently four drifting copies), or move `data/gh`
   outside the workspace root.
5. **`generatePassphrase` hangs forever.** `lib/keychain-crypto.ts:396` —
   single-byte rejection sampling, wordlist 948 → `limit=0` → infinite loop,
   UI freeze. Sample enough bytes for the bound; add a smoke test (crypto
   module has no unit tests).
6. [churn] **Tree didn't typecheck mid-review:** `files.ts` calls undefined
   `assertMutable()` (every file mutation `ReferenceError`s),
   `server/browser.ts:963` dangling `browserAssetPaths()` signature,
   `keychain-passkey.ts`/`browser-url.ts`/`browser-bridge.ts` displaced
   signatures, `KeychainPanel` imports nonexistent `isKeychainBridgeMessage`.
   Land or revert before anything else; CI/verify on a quiet tree would
   have caught all of these.

## High — security / data loss

7. **Open registration + PTY.** `server/auth.ts:74` no `disableSignUp`;
   workspace/git/terminal/built-in DB are global, not per-user. Anyone who
   can reach the origin registers and gets a terminal over the owner's
   project. If single-operator by design, say so and disable sign-up.
8. **Caps after materialising (server).** `server/browser.ts:186`
   `arrayBuffer()` then size-check (hostile upstream streams GBs into RAM;
   no timeout, no `request.signal`); `server/pdf.ts:76` same;
   `db-drivers.ts:582,956,1283` `rows.slice(0,1000)` after loading the
   whole table; `git` diff/show unbounded; ACP `readTextFile` reads whole
   file before 1 MB check. Stream with running counter + abort; cursor
   queries; cap git output with truncation flag.
9. **Redirects forward credentials cross-origin.** `server/browser.ts:186`
   rebuilds headers per hop — `Authorization`/`Cookie` for origin A resent
   to B. Strip on origin change.
10. **SSRF guard duplicated and weaker in browser.** `server/browser.ts:89`
    vs `upstream-url.ts` (pdf already uses the good one): misses
    `fe81:`–`febf:`, expanded loopback, `::`, mapped/NAT64 forms;
    `allowLocalNetwork` early-return makes metadata reachable despite the
    comment. `upstream-url.ts:104` itself misses `::127.0.0.1`, 6to4/Teredo/
    NAT64 embeddings when private network allowed. One guard + table-driven
    tests. Wisp options are process-global mutated per connection
    (`browser.ts:~440`): one `allowLocal=1` user enables private IPs for
    all live sessions, never reset.
11. **`document.writeFile` truncates on empty input.** `server/document.ts:329`
    both fields optional, neither → writes `''` over the file. Require
    exactly one; write atomically (tmp+rename). Same atomicity gap:
    `files.ts:277` in-place write, rename check-then-act overwrite race.
12. **ACP sessions/processes leak; terminal cap agent-controlled.**
    `server/acp.ts:211` no idle TTL/per-user cap, errored sessions never
    removed, terminals not killed on exit; `outputByteLimit` unbounded
    (`10**12` defeats, `0` → `slice(-0)` = whole string, O(n²) byteLength).
    Clamp, reap, clean up in exit handler. `agentEnv` passes all provider
    keys to every agent; fs restrictions are theatre while `terminal.create`
    is unrestricted — document or gate.
13. **List endpoints return full payloads.** `server/clipboard.ts:48`
    500 × (256 KB text + 256 KB html + 1.5 MB image) ≈ 1 GB JSON worst
    case; `diagrams.ts:26` full code × unbounded; `keychain.ts:169` all
    payloads, no pagination/sync. Metadata+preview in list, payload by id.
14. **Autofill host matching too broad.** `lib/keychain-autofill.ts:51` —
    subdomain relation both directions; hand-rolled suffix list matches
    `alice.github.io` ↔ `bob.github.io`. Exact host or page-is-subdomain
    only; real public-suffix list; normalise trailing dot/IDNA.
15. **Vault store keeps key+plaintext across vault change.**
    `lib/keychain-vault.ts:45` `setVault(null/other)` leaves `vaultKey` and
    decrypted items; writes can encrypt under the wrong vault's key. Lock
    on id change/null. Panel side: async completions `upsertItem` after
    lock repopulate plaintext (`KeychainPanel.tsx:392`) — capture unlock
    epoch, abort writes if changed. `SecretField` revealed state persists
    across items (`components/keychain/fields.tsx:79`) — key by item id.
16. **Chat mirror is global, not per-account.** `components/chat/api.ts:87`
    localStorage mirror survives sign-out, renders for next account. Key by
    user id, clear on sign-out. Same class: clipboard sync merges previous
    user's history after account switch (`ClipboardSync.tsx:43`); layout/
    settings debounced saves discarded or land after switch
    (`App.tsx:101,389`).

## High — correctness / races (the recurring shape)

17. **Every settings write can remount the shell.**
    `lib/settings.ts:486` + `lib/shell-layout.ts:190` — default layout
    regenerated with fresh `instanceId`s per `applySettings()`; used as
    React keys → omnibar focus loss, sidebar state loss, jank while
    dragging theme sliders. Deterministic ids, cache seed, reparse only
    when seed inputs change, preserve identity. Theme editing writes the
    full pipeline per pointermove (`ThemeEditor.tsx:55`) — draft + CSS-var
    preview, commit on release.
18. **First settings change after sign-in swallowed.** `App.tsx:389`
    `first=true` guard ignores first real callback (subscribe doesn't fire
    immediately). Track last-synced value instead.
19. **`useKeyCommand` emits global version change after every render.**
    `lib/keybindings.ts:52` effect without deps, always emits; possible
    render/effect loop; cleanup deletes by label (can remove another
    component's registration). Register once, handler in ref, identity-
    checked disposal. Keybinding matching is layout-fragile (`event.key`
    vs `event.code`, Alt/Shift punctuation, Ctrl=Cmd everywhere).
20. **Unsequenced saves clobber.** Document autosave (`DocumentPanel.tsx:502`,
    no revision, dirty cleared on partial failure, alternate-mode edits
    lost); Flow diagram shared `saveTimer` cancels other diagram's sync,
    delete doesn't cancel pending save (resurrects), stale-closure create/
    rename (`FlowPanel.tsx:273`); Settings persists out of order
    (`SettingsPanel.tsx:165`); layouts/settings blobs last-write-wins
    server-side (`server/trpc.ts:50`) despite `updatedAt` being returned.
    One pattern everywhere: single-flight queue + monotonic revision +
    optimistic-concurrency precondition.
21. **Stale-closure bugs with Biome ignores.** `DocumentPanel.tsx:239`
    PDF→Typst permanently fails (`extractToDoc` omitted from deps);
    `PdfPanel.tsx:454` multi-page highlight spreads stale `annotations`;
    `DiagramVisualEditor.tsx:866` duplicate/copy act on previous selection;
    Browser history stack desync + `setStackIndex` inside updater
    (`BrowserPanel.tsx:122`); private tabs leak bookmarks/downloads/session.
    Functional updates, explicit target passing, one navigation reducer.
22. **Document PDF mode reload-loops.** `DocumentPanel.tsx:1077` fresh
    `pdfSource` object per render + `onBytesChange` new identity per load →
    destroy/reload cycle. Memoize on primitive fields, callbacks via refs.
23. **GitHub disconnect/finalize race resurrects connections.**
    `server/github-auth.ts:437` — disconnect during finalize → row deleted
    → finalize persists → token back. `currentStatus` query has write side
    effects (spawns gh, writes DB on every poll). Await finalize in
    disconnect; move adoption into `start`; cache negatives.
24. **Terminal WS: no backpressure, no exit handling.**
    `server/index.ts:176` `ws.send` return ignored (`yes` buffers
    unboundedly), `proc.exited` unobserved (dead PTY hangs), timer not
    cleared on close, spawn throw leaks terminal. Resize frames cast not
    validated (`:240`, NaN/huge accepted, `null` JSON typed into shell).
25. **Pool-client poisoning.** `db-drivers.ts:562,913` user `begin;`/GUCs/
    advisory locks/temp tables persist on pooled client for next borrower.
    Destroy on dirty, or always-transaction + `DISCARD ALL`. Driver cache
    races resurrect stale credentials, unbounded (`database.ts:178`).
    SQLite synchronous on the event loop, no query timeout — recursive CTE
    hangs the whole API (`db-drivers.ts:989`).
26. **Diagram parser mutates on failed statements.**
    `lib/diagram-model.ts:673` — `click A "…"` invents node `click` *and*
    preserves the line; class styles overwrite explicit `style` (precedence
    reversed) then `classDef` dropped; `fontSize` parsed never emitted;
    edge metadata keyed by index (reorder reassigns routing); templates
    hand out shared mutable models. Parse to scratch, commit on success.
27. **Hand-mirrored tRPC client types = drift risk.**
    `lib/browser-client.ts:101`, `document.ts:424`, `pdf.ts:224`,
    `keychain-vault.ts:68` — routers are wired now; delete structural
    clients, use inferred `AppRouter`. Biggest type-safety win available.
    Same: casts of DB JSON without validation across chat/clipboard/
    keychain/browser/document/pdf serializers; `noUncheckedIndexedAccess`
    evidently off (`const [row] = …; serialize(row)` unchecked in ~8
    places).

## Medium

### Server

- `chat.ts:73` body null/array → unhandled 500; no message/size/temperature
  caps, any model, no rate limit; validate with zod. Append+touch not
  transactional, touch clobbers concurrent rename with stale title
  (`:205,305`); owned-check then second query TOCTOU (`:262`); gateway
  `/models` preflight per request, 502 leaks internal URL (`:39,117`).
- `acp.ts` `startAcpSession` ~260 lines; `connection: undefined as unknown
  as …`; `withTimeout` timer leak; SSE never terminates on done (`:600`);
  no prompt timeout; `conversationId` ownership unverified; permission
  `optionId` unvalidated; dead `PendingPermission.request`.
- `percy.ts:126` unknown status → `'done'` + archives both files (malformed
  status finalizes exchange); corrupt outbox = `'waiting'` forever;
  `exists` reads whole file; `.tmp` leak on failure; owner DB hit per poll;
  "first user is owner" footgun.
- Browser WS relay: unbounded pre-open queue, no handshake timeout, no
  backpressure, unguarded send to closed client (`browser.ts:508`).
  Downloads: stat-then-write race, DB-only delete leaks files forever.
  History/bookmarks/clipboard select-then-insert on non-unique indexes →
  duplicates, lost-update `visitCount`; `ilike` unescaped `%_`, seq scan
  over 256 KB clipboard text.
- `clipboard.ts:80` client-supplied hash trusted (same hash, different
  content silently dropped); `kind:'files'` dead enum; inconsistent
  not-found contract; `MAX_TEXT` chars not KB. `diagrams.update` empty
  patch bumps `updatedAt`; no count cap.
- Document convert/compile: no concurrency limit (parallel pandoc/typst
  saturates CPU), `tools` spawns `--version` per call uncached;
  `runBinary` inherits full server env (DB URL, auth secret) — minimal env
  like ACP; SIGKILL child not process group; output size checked after
  read; typst `@preview` network egress; `state.save` no optimistic
  concurrency; `readFile` 64 MB base64 in tRPC, lossy non-UTF8 decode.
- Keychain server: vault create check-then-insert → raw DB 500; duplicate
  item ids opaque, bulk import all-or-nothing; `updateWrapped` partial
  patch can brick vault (salt without wrapped key), no version check;
  delete/emptyTrash no re-auth; HIBP no timeout, rate-limit Map never
  evicts, side-effecting query.
- PDF range theatre: whole file buffered, every pdf.js range request
  re-downloads remote PDF, no ETag; `bytes=5-3` invalid 206; HEAD 405;
  CR/LF filename → Headers throw 500; error-code mapping wrong
  (UNAUTHORIZED→403, INTERNAL→400).
- `index.ts` prefix routing without boundary (`/api/authXYZ` → auth);
  unauthenticated `/api/health` wildcard CORS + DB check per request;
  watcher never restarts after error, `pendingPaths` unbounded.
- `files.ts` search: two sequential ripgreps, full file list per query, no
  abort, partial stdout on error presented as complete; `list` realpath+
  stat per entry unbounded `Promise.all`; broken symlink can't be
  deleted/renamed (`stat` not `lstat`).
- `git.ts` no timeouts/serialisation (fetch/pull/push hang, index.lock
  races), raw stderr + credential-bearing remote URLs to client,
  `validateRepoPath` re-implements `isEnvFile`, directory stage/discard
  acts on `.env` inside.
- `db/index.ts` pool: no max/timeouts/`pool.on('error')` (idle error =
  process crash), `checkDatabase` can hang. `auth.ts` secret optional
  (no fail-fast), stored-password key `sha256(secret)` no salt/AAD/version,
  over-broad OAuth scopes (`repo`+`workflow`, `gmail.readonly` unused),
  Apple secret minted once at import (180-day expiry, malformed key crashes
  API). `procedure.ts` providerFetch no timeout, unvalidated cast,
  catch-all fallback masks DB failures.
- `db-drivers.ts` SSL `rejectUnauthorized:false` (encryption without
  authentication); saved-connection host unrestricted (SSRF/port-scan);
  `assertIdent` rejects legitimate quoted/unicode objects; `columnDdl`
  raw default interpolation, multi-column PK invalid DDL; MySQL
  insert/update return semantics inconsistent with PG/SQLite.
- `github-auth.ts` `ghEnv` spreads full `process.env` into gh child (the
  leak `terminal-env.ts` exists to prevent); hardcoded proxy fallback in
  product code; `getConnectionRow` swallows all errors as "not connected";
  flow tombstones never evicted.

### Client shell

- `applySettings()` partial-patch semantics inconsistent (some keys
  preserve, others reset: theme, overrides, backdrop, pinned…) — normalize
  once against current values. Shell-layout reset undone by pending persist
  timer; drop outside region persists cross-region move instead of
  reverting (`ShellLayout.tsx:55,645`).
- Omnibar stale suggestion promises reopen dropdown for previous panel
  (`Omnibar.tsx:118`); toolbar/omnibar registries JSON-stringify
  contributions every render and signatures omit icons/defaults.
- `GlobalContextMenu` builds full menu JSX while closed, on every shell
  render. Group headers subscribe to whole `dirtyFiles` — typing re-renders
  every header. `ensureLayoutWiring()` + `syncStore()` scan after every
  shell render (HMR workaround in runtime path). Dockview init has no
  unmount teardown.
- Lazy dialogs defeated: `AuthDialog`/`ClipboardManagerDialog` lazy but
  siblings statically imported from same modules (`App.tsx:35`,
  `shell-elements.tsx:32`) — already in shell chunk.
- Auth submit no `try/finally` — network throw = permanently busy form;
  password retained after close/mode switch. Clipboard history mutated in
  place, image hash = first 4 KB + length (collisions), unvalidated stored
  items, add+prune concurrent unordered, paste capture records secrets into
  ordinary fields; `clipboard.clearOnLogout` dead setting (and would delete
  server history if wired as-is).
- Sidebar view state lost on switch/collapse despite comments; command
  definitions duplicated across menubar/context-menu/palette with diverging
  labels/icons/feedback — one shell-command catalog. Location switcher
  debounced local filtering, stale empty states, ineffective memo;
  palette stale file results + "No results" flash; panel error boundary
  retry can't recover failed lazy chunk.
- Type holes at extension points: `useSetting<T>()` unvalidated cast, shell
  element IDs plain `string` (typos render nothing), context payloads
  `Record<string,string>`, `(string & {})` defeats exhaustiveness.
  Dead exports: `HeaderOmnibar` family, `registerTooltip`, misleading
  `SignedOut*` names, `FileTreeElement` renders `SidebarSection`.
  Theme vars `--titlebar-height` etc. editable but ineffective. `Tip`
  remounts child on toggle; animated-icon listeners bound to mount-time
  ancestor.

### Client panels

- Editor: no external-change conflict detection (save silently overwrites),
  controlled Monaco re-renders per keystroke, `editorRef` never cleared on
  dispose, format-on-save races typing. Database `parseValue` silently
  corrupts (empty numeric→0, bigint precision loss, invalid JSON→string).
  FileTree/SourceControl global action registration assigned during render,
  never cleared; dual instances (sidebar+tab) first-wins registry → wrong
  instance acts. OTP camera leaks if unmount before scan resolves.
- Perf: Database columns recreated per draft keystroke, 500 rows no
  virtualization, invalidate-all per edit, resize writes localStorage per
  pointermove. PDF per-page maps rebuilt every render defeating memo,
  scroll re-renders all pages. WYSIWYG `getJSON()+getHTML()` per keystroke,
  uncapped base64 images, find/replace may interpret HTML, link schemes
  unvalidated. Diagram `commit()` stringifies whole model, 100 full-model
  history, O(n²) position scans; Mermaid preview renders in visual mode.
  Chat markdown reparse per token, stick-key O(n) per render (ACP O(n²)).
- Keychain UX: controlled derived text fields fight typing (URLs/tags/OTP),
  secret edit fields plain text, unsaved draft silently discarded, HOTP
  persist failure unhandled, breach check sets state after lock, whole-panel
  re-render (no selector). Import/export retains passwords after close,
  export key zeroed only on success, no import size cap.
- Git word-diff synchronous uncapped, duplicate hunk keys, diff query errors
  render as empty file. Browser find per keystroke no debounce, view-source
  huge `<pre>`, stale bookmark toggle, session timer not cleared. Terminal
  cleanup race (writeln after dispose), no reconnect UI, input while
  connecting dropped, DOM query per keystroke.
- Duplication: GitPanel vs SourceControl, GitHubPanel vs GitHubBrowser,
  sidebar toggle/resize copy-pasted ×6, contribution objects rebuilt per
  render (Document templates ×3, Browser actions ×3). Giant files mix data/
  menus/dialogs/rendering — split hook + subcomponents by domain.

### Client libs

- Crypto hardening: KDF params from server/export trusted (crafted `m`/`t`
  = OOM/hang; `algorithm`/`version` unchecked); no NFC password
  normalisation (cross-device lockout); metadata unauthenticated, no
  rollback protection (hash metadata into AAD + per-item version);
  `JSON.parse as ItemPayload` unvalidated, payload not discriminated union
  → `as LoginPayload` crashes; zeroing inconsistent; export no strength
  floor in lib.
- Passkey lib trusts inputs: no origin↔rpId binding check, allow-list
  unverified, `excludeCredentials` ignored, UV always asserted, counter
  wraps, `parseAuthenticatorData` no bounds checks.
- Import/export: CSV trims passwords, Bitwarden drops types/fields silently,
  raw SyntaxError for encrypted exports, formula injection in CSV export.
  OTP: unknown algorithm → SHA1 silently (wrong codes), invalid config
  throws at render, camera stream leak, full-res QR decode, jsqr/qrcode
  dragged into vault chunk.
- Browser engine: keepalive interval forever + full blocklist every 15 s,
  `activeWorker` stale after SW update, ready reported with dead SW,
  clear-site-data deletes *all* origin caches, session list unbounded.
  Omnibox: `user:pass@host` becomes search query (credential leak),
  `999.999.999.999` host-like, suffix appended after fragment.
- Document/PDF libs near-parallel duplicates; upload identity name+size
  collisions overwrite state; ESM cycles lib↔store; mirror JSON unvalidated;
  pending-source single slot, retained ArrayBuffer. PDF ops:
  `ignoreEncryption` silent, rotate unvalidated, form fill silent-ignore/
  typo-uncheck, merge drops outlines/forms/metadata silently, worker
  failure disables PDF forever, search rect math LTR-only.
- Typst serializer doesn't round-trip its own escapes (`]` in bold/table,
  line-start `-`/`+`/`=`, ``` in code) — self-round-trip should be a
  tested invariant.
- Store: persisted state no version/migrate/validation; setters without
  equality guards (persist+rerender per drag pixel); `recentFiles` recency
  destroyed; `dirtyFiles` never cleaned on close; `Date.now()` nonces;
  persisted stale `selectedFile`; god-object + duplicated one-shot-request
  pattern. `useFileWatch`: account switch keeps old socket auth, reconnect
  forever on accept-then-close, invalidation storm on bursts.

## Low / cross-cutting

- Schema: enum columns bare `text` (casts exist because of this) — `pgEnum`
  or `$type<Union>()` + check; missing FK indexes (`diagrams.userId`,
  `conversations.userId`, `chat_messages.conversationId`,
  `db_connections.userId`); dedupe indexes non-unique; `sizeBytes` integer
  overflows >2 GiB; `updatedAt` no `$onUpdate` (driver cache depends on it).
- `process.cwd()` as project root re-derived in 5 files; ignore-lists ×4
  drifting; five inconsistent error-mapping wrappers; `githubAuth.me` ≡
  `.status`; stale `/tmp/*-integration.md` references in comments ×6;
  scramjet assets `max-age=86400` no etag (stale bundle after upgrade).
- Colour parser: `%` channels/hsl/named/oklch units → null → silent
  fallback; `rgb(1.2.3,0,0)` → `#NaN0000` (the Monaco-crash class);
  alpha unclamped. Blocklist allocates+lowercases ~100 domains per call on
  hot path, duplicate entry, regexes recompiled per call. Monaco import-time
  side effects, theme redefined per editor, clipboard double-write.
  Outline truncates at 5000 lines silently, false positives in fences.
  i18n: all locales eager in initial chunk, untyped keys, mixed conventions,
  no plurals, hardcoded `lng:'en'` flash (parity itself complete).
  Brand icons black-on-dark invisible, generator script not checked in.
  Base64 implemented ×3, `concatBytes` ×2. Silent `catch {}` collectively
  invisible. Long positional parameter lists; `auth-client` touches
  `window` at import.
- Panels: native `title=` ×2 (tooltip rule), favicons fetched direct
  (leaks browsing hosts, bypasses proxy), hard-coded English strings,
  `mermaid.*` ids after Diagram rename, copy timeouts not cleaned,
  index keys in create-table draft, per-thumbnail observers.

## Done well

- Owner-scoping discipline: `userId` from session in WHERE, atomically with
  mutation — no IDOR shapes in CRUD routers. Values parameterised,
  identifiers catalog-validated + quoted in db-drivers.
- `workspace-path.ts` checks requested *and* symlink-resolved target incl.
  deepest-existing-ancestor; `upstream-url.ts` thorough IP classification
  with residual TOCTOU honestly documented.
- Keychain envelope: random vault key, XChaCha20-Poly1305 fresh nonces,
  id+type AAD, Argon2id, HKDF recovery, re-wrap on password change.
  HIBP k-anonymity + padding + rate limit. Clipboard sensitive-target
  exclusion, auto-clear.
- Chat: gateway key server-only, preflight 502, transactional replace.
  ACP: env allowlist, ENOENT hints, permission timeouts, event replay.
  Percy bridge: atomic mailbox, UUID path guard, owner gate.
- Document tools: argv-only spawn, pandoc `--sandbox`, typst `--root`
  temp dir + finally cleanup. Manual redirects with per-hop SSRF checks;
  private tabs filtered server-side pre-persistence.
- Diagram `extraLines` preservation + layout in Mermaid comment; browser SW
  scope pitfalls handled and explained; honest redaction docs.
- Client: fresh-closure registries, per-key settings snapshots, edge-area
  intent modelling, defensive layout pruning, lazy-loading discipline,
  terminal/PDF disposal and virtualization, markdown renderer builds React
  nodes (no HTML injection), complete cs/sk parity, `color/` exemplar.

## Prioritised refactor list

1. **Stop the bleeding [churn]:** land/revert half-done splits; verify green
   on quiet tree; CI runs `bun run verify` (already queued).
2. **Browser/keychain trust boundary:** separate origin or drop
   `allow-same-origin`; bridge source/origin/schema validation, derive
   host/rpId from navigated URL, confirm autofill; postMessage targetOrigin
   + random ids. (Critical 1–2, High 14–15.)
3. **Auth/workspace model decision:** single-operator (disable sign-up) or
   per-user workspace; protect `data/`+internal dirs on read; server-protect
   `showInternalTables`; read-only DB role. (Critical 3–4, High 7.)
4. **Streaming caps everywhere:** one `readBodyWithCap` (server) + cursor
   queries + git output caps; redirect credential stripping; one SSRF
   guard + tests; wisp policy isolation. (High 8–10.)
5. **Async ownership pattern, once:** revisioned single-flight save queue
   (document/flow/settings/layout/chat append), account-switch guards
   (capture userId, verify before apply; per-account mirrors), unlock-epoch
   for keychain writes. Kills ~15 findings. (High 16, 20–21.)
6. **Shell identity/perf:** deterministic shell-layout ids + identity
   preservation; `useKeyCommand` register-once; context menu mount-on-open;
   dirty selector per group; theme draft preview; split lazy dialogs.
   (High 17–19.)
7. **Delete hand-mirrored clients; validate boundaries:** inferred tRPC
   types, zod at DB-JSON/event/bridge boundaries, `noUncheckedIndexedAccess`,
   discriminated keychain payload union, schema `$type`/enums + FK indexes.
   (High 27.)
8. **Process/session hygiene:** ACP reaper+cap, terminal backpressure+exit,
   watcher restart, pool bounds+error handler, git timeouts+mutex,
   convert/compile semaphore, minimal env for all child processes.
9. **List/payload discipline:** metadata-only lists + payload-by-id
   (clipboard/diagrams/keychain/chat), unique indexes + `onConflictDoUpdate`
   upserts, atomic file writes.
10. **Split god files by behaviour** (layout, db-drivers template-method,
    browser transport vs router, panels hook+subcomponents, clipboard
    access vs history, keychain crypto/vault/otp) — also fixes bundle drag.
    One shell-command catalog; shared sidebar/resize hooks.
11. **Tests where they're cheap and decisive:** passphrase generation, SSRF
    table, diagram round-trip, typst self-round-trip, colour parser,
    autofill host matching, read-only SQL bypass. Each is a found bug a
    3-line test would have caught.
