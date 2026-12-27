import { LOCAL_HOST } from '../src/lib/host-types';
import { defaultShellLayout, parseShellLayout } from '../src/lib/shell-layout';
import { parseSshConfig } from '../src/server/hosts/parse-ssh-config';
import { runOnHost } from '../src/server/hosts/run-on-host';
import { shellQuote, sshArgs } from '../src/server/hosts/ssh-args';

let failures = 0;
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}`);
  if (!ok) failures++;
};

const parsed = parseSshConfig(`
Host patrik-mac
    HostName 100.1.2.3
    User patrik
    IdentityFile /home/hatch/.ssh/id_ed25519
    ProxyCommand /home/hatch/.ssh/tailscale-proxy.sh %h %p
Host *.internal
    User nobody
Host jump-box
    HostName example.com
    Port 2222
    ProxyJump patrik-mac
`);
check('parse aliases, wildcard skipped', parsed.length === 2 && parsed[0].alias === 'patrik-mac');
check(
  'parse fields',
  parsed[0].hostname === '100.1.2.3' &&
    parsed[1].port === 2222 &&
    parsed[1].proxyJump === 'patrik-mac',
);

const aliasArgs = sshArgs({ ...LOCAL_HOST, id: 1, kind: 'ssh', sshAlias: 'patrik-mac' });
check(
  'alias connects via config',
  aliasArgs.at(-1) === 'patrik-mac' && aliasArgs.includes('BatchMode=yes'),
);
const manualArgs = sshArgs({
  ...LOCAL_HOST,
  id: 2,
  kind: 'ssh',
  hostname: 'example.com',
  username: 'patrik',
  port: 2222,
});
check('manual args', manualArgs.join(' ').includes('-p 2222 patrik@example.com'));
check('shellQuote', shellQuote("a'b") === `'a'\\''b'`);

const local = await runOnHost(LOCAL_HOST, 'echo dockflow-host-ok');
check('local exec', local.exitCode === 0 && local.stdout.includes('dockflow-host-ok'));

const layout = defaultShellLayout({});
check(
  'host-switcher default first in statusbar',
  layout.regions.statusbar[0].elementId === 'host-switcher',
);
const migrated = parseShellLayout({
  version: 6,
  regions: { titlebar: [], statusbar: [], sidebar: [] },
});
check(
  'v6 migration prepends host-switcher',
  migrated?.regions.statusbar[0]?.elementId === 'host-switcher' && migrated?.version === 7,
);

if (failures) process.exit(1);
console.log('hosts smoke all ok');
