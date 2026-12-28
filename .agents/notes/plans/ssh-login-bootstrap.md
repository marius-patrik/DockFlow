# SSH-login bootstrap (host shell, client slice)

Requirement: log in to any remote environment, wherever the server
runs, via the actual system login or an SSH key; multiple servers;
no hardcoded server.

This slice is the client-side execution contract a Tauri/companion
runner consumes, in `src/lib/remote-servers/ssh-login/`:

- `ssh-login-settings.ts` — adjustable settings (timeouts, keepalive,
  forward/remote ports, host-key policy, identities-only, agent
  forwarding) with safe defaults; secret-bearing keys are rejected.
- `build-ssh-bootstrap-plan.ts` — per-entry OpenSSH argv for a
  `probe` (fixed remote `id -un`, yielding the server-verified
  username) or a `tunnel` (`ssh -N -L`). ssh-key = BatchMode
  publickey; system-login leaves the password prompt to OpenSSH.
  Argv is an array, never a shell string; every user-supplied
  element is re-validated at the spawn boundary (leading-dash and
  metacharacter injection rejected).
- `classify-ssh-login-result.ts` — finished run → typed ok/error
  (host-key unknown/mismatch, auth denied, forward bind, DNS,
  timeout, refused, handshake), fingerprint extracted, raw stderr
  never echoed.
- `decide-host-key-trust.ts` — TOFU decision; a changed key is
  always rejected until removed out of band.

Runner landed 2026-12-28: Tauri commands in
`apps/native/src/ssh_runner.rs` (probe/tunnel start/stop, native argv
re-validation, stdin closed), client adapter + tunnel lifecycle in
`ssh-runner.ts` / `connect-remote-server.ts`, TOFU persistence in
`known-host-keys.ts`, host-key + needs-auth dialogs mounted at shell
level. Still missing for a real two-server live login: a desktop
Tauri build/run against two reachable servers, and server-side
identity mapping (verified system login → account/uid-bound
execution); until then needs-auth sign-in is that server's own
account login. No secret is stored or sent to a Dockflow server.
