# ADR-0032: Managed tailscaled per account, Remote tab

Status: Accepted (Patrik, 2026-12-27: full Tailscale client in the app,
merged with remote host management into a Remote tab, so anyone using
Dockflow can open it on any of their Tailscale devices).

Decision: Dockflow manages upstream `tailscaled`/`tailscale` binaries
(managed download into `data/tailscale/bin/`, system install as
fallback) and runs one userspace-networking daemon per Dockflow
account with isolated state + LocalAPI socket. Control is CLI argv
against that socket; serve exposes Dockflow tailnet-only over HTTPS,
funnel is explicit opt-in. The Remote panel unifies Tailscale and SSH
host management; peers convert to SSH hosts in one click.

Alternatives: Go tsnet sidecar (clean embedding, but a bespoke Go
binary + toolchain to ship/supervise; contract stays engine-agnostic
so it can replace the engine later), system-tailscale-only (no
per-account identity or login management), JS FFI over experimental
libtailscale (immature). Full comparison: .agents/notes/plans/remote-tailscale.md.

Consequences: no root/TUN needed anywhere Dockflow runs; node state
under `data/tailscale/<userId>/` is credential-grade; host-wide
exit-node/subnet routing needs kernel mode (system daemon), stated in
UI; upstream updates arrive via managed reinstall.
