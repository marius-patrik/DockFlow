# CI runners — canonical definition

Runner count is dynamic per queued jobs on both hosts: zero idle runners,
one ephemeral runner per queued `dockflow-ci` job up to capacity, teardown
after the job or idle timeout. This directory is the only definition;
machines derive their install from it. Never hand-edit machine copies —
change here, re-run the install script for that host.

- `config.json` — capacity per host class, label, poll, idle timeout,
  capacity reasoning, environment requirements, recovery design.
- `autoscaler.py` — the autoscaler both hosts run (parallel queued-job
  polling; registration tokens fetched at spawn via `gh`, never stored).
- `install-linux.sh` / `ensure-linux.sh` — VM: systemd unit derived from
  config; ensure is lightweight and idempotent, run every 15s by a
  runtime-managed Muse hook that survives VM replacement (cron watchdog
  backup only). Machine copy: `~/workspace/ci-autoscaler/`.
- `install-windows.ps1` — desktop: copies autoscaler+config to
  `C:\dockflow-ci-autoscaler`, registers `DockFlow-CI-Autoscaler`
  Scheduled Task at boot and logon (S4U, IgnoreNew) with
  restart-on-failure and Defender exclusions. Replaces the three
  fixed runner services (disable them only after dynamic pool verified).

Jobs set up their own full environment in the workflow; runners provide
only OS, template runner binaries, and `gh` auth for the autoscaler.

Pool: hosted + VM dynamic + desktop dynamic when on. Desktop is not always on and nothing depends on it being reachable; routing is by job requirements with hosted fallback, never stall waiting for a host.
- `install-macos.sh` — Mac: LaunchDaemon (RunAtLoad+KeepAlive,
  UserName=owner, NumberOfFiles 8192) so it rejoins at boot and
  survives logout; LaunchAgent fallback without sudo. Idle
  sleep held by `caffeinate -i` exactly while runners run.
Reserve first, CI remaining whole CPU: VM reserves agents (Patrik's
app is not on the VM), desktop reserves Patrik's app/server + user,
Mac reserves user session. Runner RAM is runtime-measured tree RSS,
never an estimated budget; runners run below-normal priority.
