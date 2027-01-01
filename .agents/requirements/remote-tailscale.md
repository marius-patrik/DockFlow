# Remote — Tailscale client + SSH hosts, one tab <!-- req:remote-tailscale-0001 -->

Preserved contract detail (former plan: remote-tailscale.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:remote-tailscale-0002 -->

Status: slices 1-6 merged; live login verification is the remaining <!-- req:remote-tailscale-0003 -->
PLAN TODO row. Slices 1-4 implemented (slice 4: account switching, Tailnet Lock status, subnet-route approval readout, SSH-server toggle, serve path; slice 3: subnet-route advertising with CIDR validation, exit-node advertising, DNS status, serve mapping list/add/remove, peer whois in panel; slice 2: netcheck diagnostics, whois, Taildrop send/receive, supervised managed daemon with restart backoff + per-account SOCKS5 tailnet egress, key-expiry warnings) (detection, managed install, per-account
userspace daemon, login by URL or auth key, status/peers, ping, serve
HTTPS for Dockflow, funnel opt-in, exit node, DNS readout, logout;
Remote panel merging Tailscale + SSH host management).

## Goal <!-- req:remote-tailscale-0004 -->

Anyone running Dockflow (own server, desktop/Tauri, or hosted VM) opens <!-- req:remote-tailscale-0005 -->
the **Remote** tab, connects this Dockflow to their tailnet, and opens
Dockflow from any of their Tailscale devices at a stable MagicDNS HTTPS
URL (`https://<node>.<tailnet>.ts.net`), shared by link + QR. The same
tab manages SSH hosts: a tailnet peer becomes an SSH host in one click,
and switching the active host stays one select.

## Dependency decision (evidence, 2026-12-27) <!-- req:remote-tailscale-0006 -->

Options compared: <!-- req:remote-tailscale-0007 -->

1. **Managed `tailscaled` + `tailscale` CLI (chosen).** Official static <!-- req:remote-tailscale-0008 -->
   binaries from `pkgs.tailscale.com/stable/` (Linux amd64/arm64/386/arm
   tarballs containing both binaries); Dockflow downloads them into
   `data/tailscale/bin/` on explicit user action (managed install), or
   uses a system install when present (`DOCKFLOW_TAILSCALE_BIN` override,
   then managed, then PATH). The daemon runs **per Dockflow account**
   with `--tun=userspace-networking`, its own state dir and LocalAPI
   socket under `data/tailscale/<userId>/` — no root, no TUN device, no
   system service, works in containers/VMs and beside a system
   tailscaled. All control goes through the CLI against that socket
   (`--socket=`), which is the stable public surface over LocalAPI
   (`status --json`, `up`, `serve`, `funnel`, `ping`, `set`, `logout`).
   Serve/Funnel, MagicDNS names, certs, exit nodes, subnet routes and
   key expiry are exactly upstream behaviour.
2. **Go `tsnet` sidecar.** Embeds a node in-process (userspace netstack, <!-- req:remote-tailscale-0009 -->
   ListenTLS/ListenFunnel, LocalClient) and is the cleanest embedding —
   but it is Go-only, so Dockflow would ship and supervise a bespoke Go
   binary (build toolchain, per-OS/arch release matrix, versioning)
   instead of upstream's signed static binaries. Revisit if Dockflow
   grows a Go sidecar for other reasons; the tRPC contract below is
   transport-agnostic, so swapping the engine changes no client code.
3. **Host's system tailscale only.** Zero install, but only works where <!-- req:remote-tailscale-0010 -->
   an admin already installed and logged in Tailscale, shares one node
   identity across all Dockflow accounts, and cannot offer login/serve
   management per account. Kept as the detection fallback (mode
   `system`), never the only path.
4. **JS FFI over experimental `libtailscale`.** No official binding, <!-- req:remote-tailscale-0011 -->
   immature third-party wrappers; rejected.

Userspace networking limits, stated in the UI: the node serves and <!-- req:remote-tailscale-0012 -->
reaches the tailnet (serve/funnel/SOCKS5 outbound), but host-wide
routing (using an exit node or subnet routes for the whole machine,
accepting routes into the LAN) needs a kernel TUN daemon — Dockflow
sets those preferences on the node and reports them; system mode gets
full behaviour from the host daemon.

## Contract <!-- req:remote-tailscale-0013 -->

Shared types `plugins/remote/functions/tailscale-types.ts`: `TailscaleStatus` <!-- req:remote-tailscale-0014 -->
(availability, mode `managed|system|none`, backend state, self node,
peers, tailnet, MagicDNS suffix, serve/funnel state, share URL, key
expiry, exit node, DNS), `TailscalePeer`.

tRPC `remote.*` (host-access gated, auto-projected as MCP tools): <!-- req:remote-tailscale-0015 -->
`tailscaleStatus`, `tailscaleInstall` (managed download, pinned
channel, checksum-verified when the checksum file is present),
`tailscaleUp` (auth key optional — encrypted at rest, never returned;
hostname, login server for Headscale, advertise routes/exit node,
accept routes/DNS), `tailscaleLoginUrl` (interactive login: starts
`up` and returns the auth URL to open), `tailscaleDown`,
`tailscaleLogout`, `tailscaleServe` (expose Dockflow HTTPS on the
tailnet, port configurable; `off` resets), `tailscaleFunnel`
(explicit opt-in, off by default), `tailscalePing`,
`tailscaleSetExitNode`, `tailscalePrefs` (accept routes/DNS, shields
up, SSH server toggle where supported), `peerToSshHost` (create/switch
SSH host from a peer). SSH host management stays `hosts.*`
(.agents/requirements/ssh-hosts.md) and is presented in the same Remote panel.

Persistence: per-account node state + config under <!-- req:remote-tailscale-0016 -->
`data/tailscale/<userId>/` (state file is the node's identity — treat
like a credential; auth key stored AES-256-GCM encrypted, same helper
as saved DB passwords). Daemon processes are supervised in server
memory and restarted on demand; serve config persists in node state.

## Shell <!-- req:remote-tailscale-0017 -->

`remote` panel (pinned-apps catalogue, palette, omnibar): Tailscale <!-- req:remote-tailscale-0018 -->
section (status, connect/login, share link + QR, serve/funnel, peers
with ping + add-as-SSH-host, exit node, DNS) above the SSH hosts
section (list, active switch, add/edit/delete/test, import ssh
config). Host switcher menu gains "Open Remote…". General
customisation only; no profile special cases.

## Security <!-- req:remote-tailscale-0019 -->

Host-access gate on every procedure. Funnel (public internet) is off <!-- req:remote-tailscale-0020 -->
by default and requires an explicit toggle with a plain warning.
Serve is tailnet-only. Auth keys never leave the server or appear in
responses/logs; CLI argv only, no shell interpolation; peer hostnames
validated before becoming SSH hosts. Managed install downloads only
from `pkgs.tailscale.com` over HTTPS with a size cap.

## Slice 2 additions <!-- req:remote-tailscale-0021 -->

`remote.tailscaleNetcheck` (DERP latency/UDP/IP/captive-portal parsed), <!-- req:remote-tailscale-0022 -->
`remote.tailscaleWhois`, `remote.taildropSend` (≤10 MB, basename-only),
`remote.taildropWaiting`, `remote.taildropReceive` (into
`data/tailscale/<userId>/taildrop-in/`). Managed daemon is supervised:
crash restarts with capped backoff (max 10), restart count + uptime in
status; userspace daemon also listens SOCKS5 on a deterministic
per-account localhost port for tailnet egress. Key expiry within
14 days (or expired) warns plainly in the panel.

## Slice 3 additions <!-- req:remote-tailscale-0023 -->

`remote.tailscaleSetRoutes` (CIDR-validated `set --advertise-routes`, <!-- req:remote-tailscale-0024 -->
whole set refused on any invalid entry; admin-console approval and
system-install forwarding limits stated in the panel),
`remote.tailscaleAdvertiseExitNode`, `remote.tailscaleDnsStatus`
(`dns status` parsed: MagicDNS, resolvers, split DNS),
`remote.tailscaleServeMapping` (add/remove an HTTPS serve mapping to
a localhost port + path; status now carries `serveMappings` detail
with funnel flags, `advertiseExitNode`, `sshServer`). Panel: routes
editor + exit-node toggle, DNS readout, serve mappings list/add/
remove, per-peer Whois. EN/CS/SK.

## Slice 4 additions <!-- req:remote-tailscale-0025 -->

`remote.tailscaleAccounts` (`switch --list` parsed: id/tailnet/account/ <!-- req:remote-tailscale-0026 -->
current), `remote.tailscaleSwitchAccount`, `remote.tailscaleLockStatus`
(`lock status` parsed: enabled/disabled/unknown, needs-signature,
trusted-key count; unsupported clients report unknown honestly).
Status now carries `approvedRoutes`/`pendingRoutes` (advertised routes
split by self `AllowedIPs`/`PrimaryRoutes`), and the panel warns on
routes waiting for admin approval, lists accounts with one-click
switch, shows Tailnet Lock state, toggles the Tailscale SSH server,
and takes a path for new serve mappings. EN/CS/SK.

## Slice 5 additions <!-- req:remote-tailscale-0027 -->

Status carries daemon `health` warnings and HTTPS `certDomains`; <!-- req:remote-tailscale-0028 -->
peers carry live connection detail (`curAddr`, `lastHandshake`,
`allowedIps`, `shareeNode`, derived `connection`
direct/relay/idle/offline). Panel shows health warnings, cert
domains, and per-peer direct address or DERP relay, traffic,
tags, shared-node and last-seen. `remote.tailscaleBugReport`
runs `bugreport` and returns/copies the support ID. EN/CS/SK.

## Slice 6 additions <!-- req:remote-tailscale-0029 -->

`remote.tailscaleUpdateCheck` runs `tailscale update --dry-run` only — <!-- req:remote-tailscale-0030 -->
reporting an available client update never installs one. Output is
parsed tolerantly (`parse-update-check.ts`: current/latest versions,
updateAvailable true/false, unknown stays null rather than faking
up-to-date). Panel diagnostics gains a Check-for-updates button with a
plain toast result; when an update is available an explicit
Update-now button calls `remote.tailscaleUpdateApply` (managed:
checksum-verified reinstall of the latest binaries; system: the CLI's
own `tailscale update`; not installed: honest error). EN/CS/SK.
