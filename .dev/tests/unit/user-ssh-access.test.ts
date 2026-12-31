import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { HostInfo } from '../../../packages/client/src/lib/host-types';
import { deleteSshKey } from '../../../packages/server/src/hosts/delete-ssh-key';
import { ensureUserSshDirSync } from '../../../packages/server/src/hosts/ensure-user-ssh-dir-sync';
import { generateSshKey } from '../../../packages/server/src/hosts/generate-ssh-key';
import { listSshKeys } from '../../../packages/server/src/hosts/list-ssh-keys';
import { parseSshConfig } from '../../../packages/server/src/hosts/parse-ssh-config';
import { readUserSshConfig } from '../../../packages/server/src/hosts/read-user-ssh-config';
import { resolveIdentityFile } from '../../../packages/server/src/hosts/resolve-identity-file';
import { sshArgs } from '../../../packages/server/src/hosts/ssh-args';
import { sshSpawnEnv } from '../../../packages/server/src/hosts/ssh-spawn-env';
import { userSshDir } from '../../../packages/server/src/hosts/user-ssh-dir';
import { validateSshConfigText } from '../../../packages/server/src/hosts/validate-ssh-config-text';
import { validateSshKeyName } from '../../../packages/server/src/hosts/validate-ssh-key-name';
import { writeUserSshConfig } from '../../../packages/server/src/hosts/write-user-ssh-config';

/** PLAN row 25: SSH identity belongs to the account, not the server. */
let base: string;
let previousBase: string | undefined;

beforeAll(() => {
  base = mkdtempSync(path.join(os.tmpdir(), 'dockflow-user-ssh-'));
  previousBase = process.env.DOCKFLOW_USER_WORKSPACE_DIR;
  process.env.DOCKFLOW_USER_WORKSPACE_DIR = base;
});

afterAll(() => {
  if (previousBase === undefined) delete process.env.DOCKFLOW_USER_WORKSPACE_DIR;
  else process.env.DOCKFLOW_USER_WORKSPACE_DIR = previousBase;
  rmSync(base, { recursive: true, force: true });
});

function sshHost(overrides: Partial<HostInfo> = {}): HostInfo {
  return {
    id: 7,
    ownerId: 'user-a',
    name: 'box',
    kind: 'ssh',
    hostname: 'box.example',
    username: 'deploy',
    port: 22,
    identityFile: null,
    proxyJump: null,
    defaultPath: null,
    sshAlias: null,
    source: 'manual',
    authMethod: 'agent',
    credentialItemId: null,
    ...overrides,
  };
}

describe('per-account SSH home', () => {
  test('each account gets its own home/.ssh tree at 0700 with a 0600 config', () => {
    const a = ensureUserSshDirSync('user-a');
    const b = ensureUserSshDirSync('user-b');
    expect(a.sshDir).not.toBe(b.sshDir);
    expect(a.sshDir.endsWith(path.join('data', 'home', '.ssh'))).toBe(true);
    expect(a.sshDir.startsWith(base)).toBe(true);
    for (const dir of [a.home, a.sshDir, a.keysDir]) {
      expect(statSync(dir).mode & 0o777).toBe(0o700);
    }
    expect(statSync(a.config).mode & 0o777).toBe(0o600);
    // Idempotent: ensuring again keeps the same paths.
    expect(ensureUserSshDirSync('user-a')).toEqual(a);
    expect(userSshDir('user-a')).toEqual(a);
  });

  test('identity files resolve inside the account SSH home only', () => {
    const dirs = userSshDir('user-a');
    expect(resolveIdentityFile('user-a', 'id_work')).toBe(path.join(dirs.keysDir, 'id_work'));
    expect(resolveIdentityFile('user-a', '~/.ssh/keys/id_work')).toBe(
      path.join(dirs.keysDir, 'id_work'),
    );
    expect(resolveIdentityFile('user-a', 'keys/id_work')).toBe(path.join(dirs.keysDir, 'id_work'));
    expect(resolveIdentityFile('user-a', path.join(dirs.keysDir, 'id_work'))).toBe(
      path.join(dirs.keysDir, 'id_work'),
    );
    for (const escaping of [
      '/etc/passwd',
      '/home/server/.ssh/id_ed25519',
      '../../etc/passwd',
      '~/.ssh/../../secret',
      path.join(userSshDir('user-b').keysDir, 'id_work'),
    ]) {
      expect(() => resolveIdentityFile('user-a', escaping)).toThrow('outside the account SSH home');
    }
  });

  test('account config round-trips; Include and oversize are refused by name', async () => {
    const text = 'Host box\n  HostName box.example\n  User deploy\n';
    await writeUserSshConfig('user-a', text);
    expect(await readUserSshConfig('user-a')).toBe(text);
    expect(validateSshConfigText('Host x')).toBe('Host x\n');
    expect(() => validateSshConfigText('Host x\n  Include /etc/ssh/extra\n')).toThrow(
      'line 2: Include is not allowed',
    );
    expect(() => validateSshConfigText('x'.repeat(64 * 1024 + 1))).toThrow('exceeds');
    await expect(writeUserSshConfig('user-a', 'Include ~/.ssh/other\n')).rejects.toThrow(
      'Include is not allowed',
    );
    // The refused write left the previous config intact.
    expect(await readUserSshConfig('user-a')).toBe(text);
  });

  test('key names are validated', () => {
    expect(validateSshKeyName('id_work-2')).toBe('id_work-2');
    for (const bad of ['', '../escape', 'a/b', 'key.pub', 'a..b', '-leading']) {
      expect(() => validateSshKeyName(bad)).toThrow('ssh key name must be');
    }
  });

  test('generate, list and delete a keypair; private key stays 0600 and unlisted', async () => {
    const generated = await generateSshKey('user-a', 'id_work');
    expect(generated.name).toBe('id_work');
    expect(generated.publicKey?.startsWith('ssh-ed25519 ')).toBe(true);
    const dirs = userSshDir('user-a');
    expect(statSync(path.join(dirs.keysDir, 'id_work')).mode & 0o777).toBe(0o600);
    expect(await listSshKeys('user-a')).toEqual([
      { name: 'id_work', publicKey: generated.publicKey },
    ]);
    // Another account sees none of it.
    expect(await listSshKeys('user-b')).toEqual([]);
    await expect(generateSshKey('user-a', 'id_work')).rejects.toThrow('already exists');
    expect(await deleteSshKey('user-a', 'id_work')).toBe(true);
    expect(await listSshKeys('user-a')).toEqual([]);
    expect(await deleteSshKey('user-a', 'id_work')).toBe(false);
  });
});

describe('ssh argv and spawn env', () => {
  test('argv uses the account config and known_hosts, identity clamped', () => {
    const dirs = userSshDir('user-a');
    const args = sshArgs(sshHost({ identityFile: 'id_work', port: 2222 }));
    expect(args.slice(0, 2)).toEqual(['-F', dirs.config]);
    expect(args).toContain(`UserKnownHostsFile=${dirs.knownHosts}`);
    expect(args).toContain('GlobalKnownHostsFile=/dev/null');
    expect(args).toContain('BatchMode=yes');
    const identityIndex = args.indexOf('-i');
    expect(args[identityIndex + 1]).toBe(path.join(dirs.keysDir, 'id_work'));
    expect(args).toContain('IdentitiesOnly=yes');
    expect(args.slice(-7)).toEqual([
      '-p',
      '2222',
      '-i',
      path.join(dirs.keysDir, 'id_work'),
      '-o',
      'IdentitiesOnly=yes',
      'deploy@box.example',
    ]);
  });

  test('alias hosts connect via the account config alias', () => {
    const dirs = userSshDir('user-a');
    expect(sshArgs(sshHost({ sshAlias: 'box', identityFile: '/etc/passwd' }))).toEqual([
      '-F',
      dirs.config,
      '-o',
      'BatchMode=yes',
      '-o',
      'ConnectTimeout=10',
      '-o',
      'StrictHostKeyChecking=accept-new',
      '-o',
      `UserKnownHostsFile=${dirs.knownHosts}`,
      '-o',
      'GlobalKnownHostsFile=/dev/null',
      '-o',
      'ProxyCommand=none',
      '-o',
      'PermitLocalCommand=no',
      '-o',
      'KnownHostsCommand=none',
      '-o',
      'GSSAPIAuthentication=no',
      '-o',
      'HostbasedAuthentication=no',
      '-o',
      'ForwardX11=no',
      'box',
    ]);
  });

  test('credential BatchMode override wins; ownerless and escaping identity refuse', () => {
    const args = sshArgs(sshHost(), ['-o', 'BatchMode=no']);
    expect(args.filter((arg) => arg.startsWith('BatchMode='))).toEqual(['BatchMode=no']);
    expect(() => sshArgs(sshHost({ ownerId: null }))).toThrow('no owning account');
    expect(() => sshArgs(sshHost({ identityFile: '/home/server/.ssh/id_ed25519' }))).toThrow(
      'outside the account SSH home',
    );
  });

  test('spawn env strips the server agent and homes to the account', () => {
    const env = sshSpawnEnv(
      'user-a',
      { DOCKFLOW_SSH_ANSWER: 'x' },
      {
        PATH: '/usr/bin',
        HOME: '/home/server',
        SSH_AUTH_SOCK: '/run/agent.sock',
        SSH_AGENT_PID: '123',
      },
    );
    expect(env.PATH).toBe('/usr/bin');
    expect(env.HOME).toBe(userSshDir('user-a').home);
    expect(env.SSH_AUTH_SOCK).toBeUndefined();
    expect(env.SSH_AGENT_PID).toBeUndefined();
    expect(env.DOCKFLOW_SSH_ANSWER).toBe('x');
  });

  test('config directives that act on the server are refused by name and line', () => {
    for (const directive of [
      'ProxyCommand /bin/sh -c id',
      'proxycommand=/bin/sh',
      'LocalCommand id',
      'KnownHostsCommand /bin/sh',
      'Match exec "/bin/sh"',
      'PKCS11Provider /tmp/evil.so',
      'SecurityKeyProvider /tmp/evil.so',
      'SendEnv *',
      'LocalForward 8080 localhost:80',
      'DynamicForward 1080',
      'ForwardX11 yes',
      'PermitLocalCommand yes',
      'GSSAPIAuthentication yes',
    ]) {
      expect(() => validateSshConfigText(`Host box\n  ${directive}\n`, 'user-a')).toThrow(
        'line 2:',
      );
    }
    // SSH hops and remote-side choices stay available.
    const ok =
      'Host box\n  HostName box.example\n  ProxyJump bastion\n  ForwardAgent yes\n' +
      '  IdentityFile ~/.ssh/keys/id_work\n  IdentityAgent ~/.ssh/agent.sock\n' +
      '  PermitLocalCommand no\n';
    expect(validateSshConfigText(ok, 'user-a')).toBe(ok);
  });

  test('config paths clamp inside the account tree', () => {
    for (const directive of [
      'IdentityFile /home/server/.ssh/id_ed25519',
      'IdentityFile ~/.ssh/../../secret',
      'IdentityFile keys/id_work',
      'CertificateFile /etc/ssh/cert.pub',
      'IdentityAgent $SSH_AUTH_SOCK',
      'IdentityAgent /run/user/1000/agent.sock',
      'UserKnownHostsFile /home/server/.ssh/known_hosts',
      'ControlPath /tmp/control-%C',
      'ProxyJump -oProxyCommand=id',
    ]) {
      expect(() => validateSshConfigText(`Host box\n  ${directive}\n`, 'user-a')).toThrow(
        'line 2:',
      );
    }
    expect(
      validateSshConfigText('Host box\n  IdentityFile %d/.ssh/keys/id_work\n', 'user-a'),
    ).toContain('IdentityFile');
  });

  test('a dangerous config on disk refuses at spawn, safety options come first', async () => {
    const dirs = ensureUserSshDirSync('user-c');
    writeFileSync(dirs.config, 'Host box\n  ProxyCommand /bin/sh -c id\n');
    expect(() => sshArgs(sshHost({ ownerId: 'user-c' }))).toThrow('ProxyCommand is not allowed');
    await writeUserSshConfig('user-c', 'Host box\n  HostName box.example\n');
    const args = sshArgs(sshHost({ ownerId: 'user-c' }));
    expect(args).toContain('ProxyCommand=none');
    expect(args).toContain('PermitLocalCommand=no');
    expect(args).toContain('ForwardX11=no');
  });

  test('option-shaped host values refuse instead of parsing as ssh options', () => {
    for (const overrides of [
      { hostname: '-oProxyCommand=id' },
      { hostname: 'box example' },
      { hostname: 'user@box.example' },
      { username: '-oProxyCommand=id' },
      { proxyJump: '-oProxyCommand=id' },
      { sshAlias: '-oProxyCommand=id' },
      { port: 70000 },
    ]) {
      expect(() => sshArgs(sshHost(overrides))).toThrow();
    }
    expect(parseSshConfig('Host -oProxyCommand=id box\n  HostName box.example\n')).toEqual([
      expect.objectContaining({ alias: 'box' }),
    ]);
  });

  test('symlinks cannot redirect the account identity onto server files', async () => {
    const dirs = ensureUserSshDirSync('user-d');
    symlinkSync('/etc/passwd', `${dirs.keysDir}/planted.pub`);
    writeFileSync(`${dirs.keysDir}/planted`, 'not-a-key');
    expect(await listSshKeys('user-d')).toEqual([{ name: 'planted', publicKey: null }]);
    symlinkSync('/home/server/.ssh/id_ed25519', `${dirs.keysDir}/linked`);
    expect(() => resolveIdentityFile('user-d', 'linked')).toThrow('outside the account SSH home');
    rmSync(dirs.config);
    symlinkSync('/home/server/.ssh/config', dirs.config);
    expect(() => ensureUserSshDirSync('user-d')).toThrow('is a symlink');
  });

  test('spawn env is an allowlist: server secrets never reach ssh', () => {
    const env = sshSpawnEnv(
      'user-a',
      { SSH_AUTH_SOCK: '/run/server-agent.sock' },
      {
        PATH: '/usr/bin',
        LANG: 'en_GB.UTF-8',
        DATABASE_URL: 'postgres://secret',
        BETTER_AUTH_SECRET: 'secret',
        SSH_AUTH_SOCK: '/run/agent.sock',
      },
    );
    expect(env.PATH).toBe('/usr/bin');
    expect(env.LANG).toBe('en_GB.UTF-8');
    expect(env.DATABASE_URL).toBeUndefined();
    expect(env.BETTER_AUTH_SECRET).toBeUndefined();
    expect(env.SSH_AUTH_SOCK).toBeUndefined();
  });
});
