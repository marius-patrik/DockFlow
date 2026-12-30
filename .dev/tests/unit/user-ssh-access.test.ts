import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { HostInfo } from '../../../packages/client/src/lib/host-types';
import { sshArgs } from '../../../packages/server/src/hosts/ssh-args';
import {
  deleteSshKey,
  ensureUserSshDirSync,
  generateSshKey,
  listSshKeys,
  readUserSshConfig,
  resolveIdentityFile,
  sshSpawnEnv,
  userSshDir,
  validateSshConfigText,
  validateSshKeyName,
  writeUserSshConfig,
} from '../../../packages/server/src/hosts/user-ssh-dir';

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
});
