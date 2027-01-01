import { defaultShellLayout, parseShellLayout } from '../../packages/client/src/lib/shell-layout';
import { parseSshConfig } from '../../packages/server/src/hosts/parse-ssh-config';
import { runOnHost } from '../../packages/server/src/hosts/run-on-host';
import { shellQuote } from '../../packages/server/src/hosts/shell-quote';
import { sshArgs } from '../../packages/server/src/hosts/ssh-args';

let failures = 0;
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}`);
  if (!ok) failures++;
};

const parsed = parseSshConfig(`
Host example-mac
    HostName 100.1.2.3
    User example
    IdentityFile /home/example/.ssh/id_ed25519
    ProxyCommand /home/example/.ssh/tailscale-proxy.sh %h %p
Host *.internal
    User nobody
Host jump-box
    HostName example.com
    Port 2222
    ProxyJump example-mac
`);
check('parse aliases, wildcard skipped', parsed.length === 2 && parsed[0]!.alias === 'example-mac');
check(
  'parse fields',
  parsed[0]!.hostname === '100.1.2.3' &&
    parsed[1]!.port === 2222 &&
    parsed[1]!.proxyJump === 'example-mac',
);

const aliasArgs = sshArgs({
  ...LOCAL_HOST,
  id: 1,
  ownerId: 'smoke-user',
  kind: 'ssh',
  sshAlias: 'example-mac',
});
check(
  'alias connects via config',
  aliasArgs.at(-1) === 'example-mac' && aliasArgs.includes('BatchMode=yes'),
);
const manualArgs = sshArgs({
  ...LOCAL_HOST,
  id: 2,
  ownerId: 'smoke-user',
  kind: 'ssh',
  hostname: 'example.com',
  username: 'user',
  port: 2222,
});
check('manual args', manualArgs.join(' ').includes('-p 2222 user@example.com'));
check(
  'per-account ssh config + known_hosts',
  aliasArgs[0] === '-F' &&
    (aliasArgs[1]?.includes('data/home/.ssh/config') ?? false) &&
    aliasArgs.some(
      (arg) => arg.startsWith('UserKnownHostsFile=') && arg.includes('data/home/.ssh/known_hosts'),
    ),
);
check('shellQuote', shellQuote("a'b") === `'a'\\''b'`);

const local = await runOnHost(LOCAL_HOST, 'echo dockflow-host-ok');
check('local exec', local.exitCode === 0 && local.stdout.includes('dockflow-host-ok'));

const layout = defaultShellLayout({});
const elementIds = (region: string) =>
  (layout.regions[region] ?? []).map((instance) => instance.elementId);
check(
  'layout v11: titlebar menubar, repo, separator, omnibar; toolbar bar holds global toolbar',
  elementIds('titlebar').slice(0, 4).join(',') === 'menubar,repo-selector,separator,omnibar' &&
    elementIds('toolbar').join(',') === 'toolbar-actions',
);
check(
  'layout v11: host selector in account menu, location inside omnibar',
  elementIds('sidebar').includes('account-menu') &&
    !elementIds('statusbar').includes('host-switcher') &&
    !elementIds('statusbar').includes('location-switcher') &&
    layout.version === 11,
);
const migrated = parseShellLayout({
  version: 6,
  regions: { titlebar: [], statusbar: [], sidebar: [] },
});
check(
  'v6 migration lands on v11 with host-switcher out of the bars',
  migrated?.version === 11 &&
    !Object.values(migrated.regions)
      .flat()
      .some((instance) => instance?.elementId === 'host-switcher') &&
    migrated.regions.statusbar.some((instance) => instance.elementId === 'layout-controls'),
);

if (failures) process.exit(1);
console.log('hosts smoke all ok');

// Slice 2: remote files/git/search against a temp workspace (Local
// transport stands in for ssh; same shell scripts run remotely).
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { remoteGit } from '../../packages/server/src/hosts/remote-git';
import { remoteGitStatus } from '../../packages/server/src/hosts/remote-git-status';
import { remoteList } from '../../packages/server/src/hosts/remote-list';
import { remoteRead } from '../../packages/server/src/hosts/remote-read';
import { remoteSearch } from '../../packages/server/src/hosts/remote-search';
import { remoteWrite } from '../../packages/server/src/hosts/remote-write';

const ws = mkdtempSync(path.join(tmpdir(), 'dockflow-remote-'));
writeFileSync(path.join(ws, 'hello.txt'), 'needle here\n');
writeFileSync(path.join(ws, '.env'), 'SECRET=1\n');
const fakeRemote = { ...LOCAL_HOST, defaultPath: ws };
await remoteGit(fakeRemote, ['init', '-q']);
await remoteGit(fakeRemote, ['config', 'user.email', 't@t']);
await remoteGit(fakeRemote, ['config', 'user.name', 't']);
const listing = await remoteList(fakeRemote, '');
check(
  'remote list hides .env',
  listing.entries.some((e) => e.name === 'hello.txt') &&
    !listing.entries.some((e) => e.name === '.env'),
);
check('remote read', (await remoteRead(fakeRemote, 'hello.txt')).content.includes('needle'));
await remoteWrite(fakeRemote, 'sub/new.txt', 'written remotely\n');
check(
  'remote write+read',
  (await remoteRead(fakeRemote, 'sub/new.txt')).content.includes('written'),
);
const found = await remoteSearch(fakeRemote, 'needle');
check(
  'remote search',
  found.some((r) => r.path === 'hello.txt' && r.line === 1),
);
await remoteGit(fakeRemote, ['add', '--', 'hello.txt']);
const status = await remoteGitStatus(fakeRemote);
check(
  'remote git status staged',
  status.staged.some((f) => f.path === 'hello.txt'),
);
let envBlocked = false;
try {
  await remoteRead(fakeRemote, '.env');
} catch {
  envBlocked = true;
}
check('remote .env refused', envBlocked);
console.log('hosts slice2 smoke ok');

// Slice 3: remote repos + watch snapshot/diff (Local transport stand-in).
import { mkdirSync } from 'node:fs';
import { diffWatchSnapshots } from '../../packages/server/src/hosts/diff-watch-snapshots';
import { listRemoteRepos } from '../../packages/server/src/hosts/list-remote-repos';
import { remoteRepoExists } from '../../packages/server/src/hosts/remote-repo-exists';
import { remoteRepoRel } from '../../packages/server/src/hosts/remote-repo-rel';
import { remoteWatchSnapshot } from '../../packages/server/src/hosts/remote-watch-snapshot';

mkdirSync(path.join(ws, 'proj-a', '.git'), { recursive: true });
mkdirSync(path.join(ws, '.dockflow', 'repos', 'octo', 'demo'), { recursive: true });
const repos = await listRemoteRepos(fakeRemote);
check(
  'remote repos list workspace+clone',
  repos.some((r) => r.id === 'remote:proj-a' && r.isGit) &&
    repos.some((r) => r.id === 'remote-clone:octo/demo' && r.fullName === 'octo/demo'),
);
check(
  'remote repo rel guard',
  remoteRepoRel('remote:../etc') === null && remoteRepoRel('remote:.') === '',
);
check('remote repo exists', await remoteRepoExists(fakeRemote, 'remote:proj-a'));
const snap1 = await remoteWatchSnapshot(fakeRemote);
writeFileSync(path.join(ws, 'proj-a', 'new.txt'), 'x\n');
const snap2 = await remoteWatchSnapshot(fakeRemote);
check(
  'remote watch diff sees new file, hides .env',
  diffWatchSnapshots(snap1, snap2).includes('proj-a/new.txt') && !snap2.has('.env'),
);
console.log('hosts slice3 smoke ok');

import { LOCAL_HOST } from '../../packages/client/src/lib/host-types';
import { fetchRemoteToCache } from '../../packages/server/src/hosts/fetch-remote-to-cache';
// Slice 4: Database forward contract + Document/Music/Video sources
// (Local transport stands in for ssh, same scripts run remotely).
import { isLoopbackDbHost } from '../../packages/server/src/hosts/is-loopback-db-host';
import { remoteReadBytes } from '../../packages/server/src/hosts/remote-read-bytes';
import { remoteWriteBytes } from '../../packages/server/src/hosts/remote-write-bytes';

check(
  'loopback db hosts route via forward',
  isLoopbackDbHost('localhost') &&
    isLoopbackDbHost('127.0.0.1') &&
    isLoopbackDbHost(null) &&
    !isLoopbackDbHost('db.example.com'),
);
const binary = Buffer.from([0, 1, 2, 250, 251, 10, 13]);
await remoteWriteBytes(fakeRemote, 'docs/blob.bin', binary);
const readBack = await remoteReadBytes(fakeRemote, 'docs/blob.bin', 1024);
check('remote binary write+read', readBack.bytes.equals(binary));
let exclusiveBlocked = false;
try {
  await remoteWriteBytes(fakeRemote, 'docs/blob.bin', binary, true);
} catch {
  exclusiveBlocked = true;
}
check('remote exclusive write refused', exclusiveBlocked);
const cacheDir = mkdtempSync(path.join(tmpdir(), 'dockflow-cache-'));
const fetched = await fetchRemoteToCache(fakeRemote, 'docs/blob.bin', {
  cacheDir,
  maxBytes: 1024,
});
check('remote fetch to cache', fetched.size === binary.length && fetched.abs.endsWith('.bin'));
const fetchedAgain = await fetchRemoteToCache(fakeRemote, 'docs/blob.bin', {
  cacheDir,
  maxBytes: 1024,
});
check('remote fetch cached', fetchedAgain.abs === fetched.abs);
let envWriteBlocked = false;
try {
  await remoteWriteBytes(fakeRemote, '.env', binary);
} catch {
  envWriteBlocked = true;
}
check('remote .env write refused', envWriteBlocked);
if (failures) process.exit(1);
console.log('hosts slice4 smoke ok');
