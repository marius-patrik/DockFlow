---
title: Remote requirements
status: partial
updated: 2026-12-30
---

# Remote

Status: partial (PRD §5.22). Slices 1–6 of the plan are merged —
managed per-account Tailscale client plus SSH host management in one
tab. Open gap: live login verification is a PLAN TODO row. Host update:
manifest signing implemented, auto-update defaults approval in
DECISIONS (PRD §10). Userspace networking limits are stated in the panel:
host-wide exit-node/subnet routing needs a kernel TUN daemon (system
mode).

## Purpose

The `remote` panel connects this Dockflow to the user's tailnet and
manages SSH hosts, so anyone running Dockflow opens it from any of
their Tailscale devices at a stable MagicDNS HTTPS URL, shared by
link and QR, and reaches their machines from the same tab.

## Behaviour and interfaces

- Tailscale section: availability/mode (managed, system, none),
  connect by login URL or auth key, status and peers with ping,
  whois, per-peer connection detail (direct address or DERP relay,
  traffic, tags, last-seen), serve HTTPS share link/QR and serve
  mappings, funnel as explicit opt-in, exit-node selection and
  advertising, subnet-route advertising with approval readout, DNS
  status, account switching, Tailnet Lock status, SSH-server toggle,
  daemon health warnings, certificate domains, key-expiry warnings,
  netcheck diagnostics, Taildrop send/receive, bug-report ID, and an
  update check that only reports (dry-run), plus an explicit
  Update-now action when one is available (managed: checksum-verified
  reinstall of the latest binaries, stopping managed daemons so the
  node respawns on the updated binary; system: the CLI's own updater).
- SSH hosts section: list, active-host switch, add/edit/delete/test,
  import ssh config; a tailnet peer becomes an SSH host in one click,
  and the host switcher menu gains "Open Remote…". `hosts.list` pages
  by keyset cursor on `(created_at, id)` (database.md §22, local host
  on the first page only); the switcher and this panel page through
  every host via `fetchAllHostPages`, gate `hosts-keyset.test.ts`.
- Tools register through the global toolbar, omnibar, context menus,
  and keybindings; EN/CS/SK throughout.

## API, data and persistence

- Shared types `plugins/remote/functions/tailscale-types.ts` (`TailscaleStatus`,
  `TailscalePeer`). tRPC `remote.*` (host-access gated, auto-projected
  as MCP tools): `tailscaleStatus`, `tailscaleInstall`,
  `tailscaleUp`, `tailscaleLoginUrl`, `tailscaleDown`,
  `tailscaleLogout`, `tailscaleServe`, `tailscaleFunnel`,
  `tailscalePing`, `tailscaleSetExitNode`, `tailscalePrefs`,
  `tailscaleNetcheck`, `tailscaleWhois`, Taildrop procedures,
  `tailscaleSetRoutes`, `tailscaleAdvertiseExitNode`,
  `tailscaleDnsStatus`, `tailscaleServeMapping`,
  `tailscaleAccounts`, `tailscaleSwitchAccount`,
  `tailscaleLockStatus`, `tailscaleBugReport`,
  `tailscaleUpdateCheck`, `tailscaleUpdateApply`, and `peerToSshHost`. SSH host management
  stays `hosts.*`, presented in the same panel.
- The engine is upstream `tailscaled`/`tailscale`: managed download
  into `data/tailscale/bin/` on explicit user action (system install
  as fallback, `DOCKFLOW_TAILSCALE_BIN` override), one
  userspace-networking daemon per account with isolated state and
  LocalAPI socket under `data/tailscale/<userId>/`, supervised with
  capped-backoff restart and a per-account SOCKS5 tailnet egress.
  Serve config persists in node state; SSH hosts persist in Postgres
  (`ssh_hosts`, `user_active_host`).

## Configuration

Serve port and path, hostname, login server (Headscale), advertised
routes/exit node, accept-routes/DNS, shields-up, and the SSH-server
toggle are panel configuration persisted in node state; the binary
source is host configuration (`DOCKFLOW_TAILSCALE_BIN`, then managed,
then PATH). Panel behaviour follows shell settings and profile
layers; there is no dedicated `remote` namespace in `settings.yaml`
beyond `remote.autoForwardPorts`.

## Invariants and security

- Every `remote.*` and `hosts.*` procedure is host-access gated and
  scoped to the signed-in account; one account's node identity, peers,
  and hosts never surface to another.
- Serve is tailnet-only; funnel (public internet) is off by default
  and requires an explicit toggle with a plain warning. Node state
  under `data/tailscale/<userId>/` is credential-grade; auth keys are
  AES-256-GCM encrypted at rest and never returned or logged.
- Control goes through CLI argv against the account socket — no shell
  interpolation; peer hostnames and advertised CIDRs are validated
  (the whole route set is refused on any invalid entry), Taildrop is
  size-capped and basename-only, and managed install downloads only
  from `pkgs.tailscale.com` over HTTPS with a size cap.

## Verification

`.dev/scripts/remote-smoke.ts` and `.dev/scripts/hosts-smoke.ts` cover status
parsing, procedure gating, and host management; `bun run verify`
gates unit tests, format, and UI screenshots. Live login against a real tailnet is the named TODO verification row.

## Links

- Product: [PRD §5.22](../../PRD.md), [PRD §2](../../PRD.md) (host login as
  the access gate), [PRD §10](../../PRD.md) (host update direction)
- Decisions: [ADR-0032 managed tailscaled](../decisions/0032-managed-tailscaled-remote-tab.md),
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md)
- Plans: [remote-tailscale](../plans/remote-tailscale.md)
  (master plan + contract),
  [remote-host-shell](../plans/remote-host-shell.md),
  [remote-server-login](../plans/remote-server-login.md),
  [ssh-hosts](../plans/ssh-hosts.md),
  [host-access](../plans/host-access.md),
  [update-and-version-switching](../plans/update-and-version-switching.md)
- Sibling contracts: [shell.md](shell.md), [terminal.md](terminal.md)
