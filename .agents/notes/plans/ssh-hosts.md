# SSH hosts — plan & contract

Status: slice 4 implemented (registry, switcher, terminal, Explorer
files, git, search, repos, watch, ACP, Database, Document, Music and
Video sources on selected host).

## Goal

SSH-first: every host-bound feature (Explorer, Source Control, Terminal,
repos, Database, Document, Music, Video, ACP, search, watch) runs against
the **selected host**. The machine Dockflow's server runs on is the
built-in **Local** host and the default. Switching host is one select in
the shell (status bar by default, movable like every shell element);
panels follow the selection with no per-panel host UI.

## Transport decision

System OpenSSH (`ssh`/`sftp` binaries) driven by the server — no new
dependency. It inherits `~/.ssh/config`, ProxyCommand/ProxyJump, agents,
known_hosts and hardware keys exactly as the user's terminal does
(e.g. Tailscale proxy hosts). A JS SSH library would re-implement all of
that worse. All invocations: `BatchMode=yes` (never hang on a prompt),
`ConnectTimeout`, argv arrays only (no shell string interpolation of
user input; remote commands are fixed templates with single-quoted,
escaped path arguments).

## Data model (Postgres, per account)

- `ssh_hosts`: id, user_id, name, hostname, username, port (22),
  identity_file, proxy_jump, default_path, ssh_alias (when imported from
  ssh config, connects via the alias so config options apply), source
  (`manual`|`ssh-config`), timestamps. No passwords/passphrases stored —
  key/agent auth only.
- `user_active_host`: user_id PK, host_id nullable (null = Local).
- Internal tables (hidden from Database panel guard).

## Contract

Shared types `packages/client/src/lib/host-types.ts`: `HostInfo { id: 'local'|number,
name, kind: 'local'|'ssh', hostname, username, port, defaultPath, … }`.

tRPC `hosts.*` (host-access gated, auto-projected as MCP tools):
`list` (Local first + activeId), `create`, `update`, `delete`,
`importSshConfig` (parse server `~/.ssh/config`, upsert by alias),
`test` (BatchMode connect, returns uname/hostname/latency or error),
`setActive`, `active`, `exec` (command on active/specified host, capped
output, timeout), `listDir`/`readFile`/`writeFile` (SFTP-equivalent over
ssh, base64, capped), `forwardStart`/`forwardStop`/`forwardList`
(`ssh -N -L` local forwards, registry in server memory).

Server transport `packages/server/src/hosts/` one-function-per-file:
`parse-ssh-config`, `ssh-args` (argv builder), `run-on-host`
(local spawn | ssh exec, same result shape), `active-host` (resolve
user's host row or Local), `port-forwards`.

## Routing rules

- Terminal WS: remote active host → PTY runs `ssh -tt <target>` (cd
  default_path); Local unchanged.
- Host-bound routers resolve `activeHost(userId)` and execute through
  `run-on-host`; Local keeps today's in-process fast paths.
- Slice 1 routes: terminal, `hosts.exec`, `hosts.listDir/readFile/
  writeFile`, port forwards. Slice 2 routes: `files.*` (list/read/
  write/create/rename/delete/copy/upload/search) and `git.*` (status/
  log/branches/diff/show/stage/unstage/discard/commit/checkout/branch/
  push/pull/fetch/remotes/hunks/applyHunk) through `runOnHost` when the
  selected host is SSH; Local keeps in-process fast paths. Remote root
  = host `defaultPath` or login home; paths stay root-relative, `.env*`
  and internal dirs refused, final symlinks refused on read/write,
  POSIX remotes. Slice 3 routes: repos (workspace folders under the
  host root + clones under `<root>/.dockflow/repos`, cloned with the
  remote's own git credentials — no token leaves this server; active
  repo is per account per host and re-roots files/git/watch/terminal/
  ACP through `effectiveHost`), watch (3s polling snapshot diff over
  ssh, same change shape as the local watcher), ACP (agent binary
  spawns on the selected host over OpenSSH, session cwd = resolved
  remote root, fs read/write + terminal create route remotely with
  the same .env/internal guards; provider keys stay in the remote
  login environment). Slice 4 routes: Database (a loopback
  Postgres/MySQL connection is the selected host's database, reached
  through a reused `ssh -N -L` forward bound to 127.0.0.1, driver
  cache keyed per host+forward; non-loopback hosts connect directly;
  a SQLite file path materialises to a local snapshot cache keyed by
  size+mtime, writes land in the snapshot), Document
  (readFile/writeFile/upload stream binary bytes over ssh under the
  remote root), Music (`music.importFromHost` imports a file/folder
  from the selected host into the content-addressed store), Video
  (probe/open materialise the remote file once into
  `data/video-cache/remote`, keyed by host+path+size+mtime, so
  ffprobe/ffmpeg/Range keep seekable local files). Binary transport
  is `packages/server/src/hosts/remote-source.ts` (streaming `cat`, same
  .env/internal/symlink guards); DB forwarding is
  `packages/server/src/hosts/db-forward.ts`.
- Switching host invalidates host-bound queries client-side (query keys
  carry active host id where panels adopt it).

## Shell

`host-switcher` shell element (status bar default, before repo
selector): select of Local + configured hosts, connection dot from last
test, Manage… opens Settings → Hosts (add/edit/delete/test/import).
General customisation only — an ordinary shell element, movable/hidable
per profile like any other.

## Security

Host-access gate on every procedure incl. list (hostnames are
infrastructure data). Identity files are paths on the server, never
uploaded keys. Remote paths are data, quoted; `.env` read refusal applies
on remote reads too. Port forwards bind 127.0.0.1 only.
