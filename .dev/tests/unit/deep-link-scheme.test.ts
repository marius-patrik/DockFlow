import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { buildDockflowLink } from '@/lib/deep-links/build-dockflow-link';
import { parseDockflowLink } from '@/lib/deep-links/parse-dockflow-link';
import { registerWebProtocolHandler } from '@/lib/deep-links/register-web-protocol-handler';

const ROOT = path.join(import.meta.dir, '..', '..', '..');

describe('deep links current host scheme (PLAN row 50)', () => {
  test('scheme, web+ and https spellings parse to one target, no host in scheme form', () => {
    const built = buildDockflowLink('ui.openPanel', { panelId: 'appearance', tab: 'profiles' });
    expect(built).toBe('dockflow://action/ui.openPanel?panelId=appearance&tab=profiles');
    expect(parseDockflowLink(built)).toEqual({
      path: 'ui.openPanel',
      input: { panelId: 'appearance', tab: 'profiles' },
      form: 'scheme',
    });
    expect(parseDockflowLink(`web+${built}`)).toEqual({
      path: 'ui.openPanel',
      input: { panelId: 'appearance', tab: 'profiles' },
      form: 'scheme',
    });
    expect(parseDockflowLink('https://host.example/link/ui.openPanel?panelId=settings')).toEqual({
      path: 'ui.openPanel',
      input: { panelId: 'settings' },
      form: 'https',
    });
    expect(parseDockflowLink('/link/ui.openSettingsTab?tab=profiles').form).toBe('in-app');
  });

  test('secret and malformed links refuse by name in every spelling', () => {
    expect(() => parseDockflowLink('dockflow://action/keychain.get')).toThrow('never linkable');
    expect(() => parseDockflowLink('web+dockflow://action/githubAuth.token')).toThrow(
      'never linkable',
    );
    expect(() => parseDockflowLink('dockflow://action/notapath')).toThrow('not an action path');
    expect(() => parseDockflowLink('')).toThrow();
  });

  test('web handler registers web+dockflow on the current origin, refuses honestly otherwise', () => {
    const calls: [string, string][] = [];
    const nav = {
      registerProtocolHandler: (scheme: string, url: string) => {
        calls.push([scheme, url]);
      },
    };
    expect(registerWebProtocolHandler(nav, 'https://host.example')).toBe('registered');
    expect(calls).toEqual([['web+dockflow', 'https://host.example/?deepLink=%s']]);
    expect(registerWebProtocolHandler({}, 'https://host.example')).toBe('unsupported');
    expect(
      registerWebProtocolHandler(
        {
          registerProtocolHandler: () => {
            throw new Error('denied');
          },
        },
        'https://host.example',
      ),
    ).toBe('refused');
    expect(registerWebProtocolHandler(nav, '')).toBe('refused');
  });

  test('native config registers the dockflow scheme on desktop and mobile', () => {
    const config = JSON.parse(readFileSync(path.join(ROOT, 'apps/native/tauri.conf.json'), 'utf8'));
    expect(config.plugins['deep-link'].desktop.schemes).toEqual(['dockflow']);
    expect(config.plugins['deep-link'].mobile).toEqual([{ scheme: ['dockflow'], appLink: false }]);
  });
});
