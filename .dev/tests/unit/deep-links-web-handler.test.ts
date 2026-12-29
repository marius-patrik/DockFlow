import { describe, expect, test } from 'bun:test';
import { buildDockflowLink } from '@/lib/deep-links/build-dockflow-link';
import { buildHttpsDockflowLink } from '@/lib/deep-links/build-https-dockflow-link';
import { parseDockflowLink } from '@/lib/deep-links/parse-dockflow-link';
import { registerWebProtocolHandler } from '@/lib/deep-links/register-web-protocol-handler';

describe('deep links current-host spellings (PLAN row 50)', () => {
  test('scheme, web scheme and https spellings parse to the same target', () => {
    const input = { panelId: 'appearance', tab: 'profiles' };
    const scheme = parseDockflowLink(buildDockflowLink('ui.openPanel', input));
    const web = parseDockflowLink(
      buildDockflowLink('ui.openPanel', input).replace('dockflow:', 'web+dockflow:'),
    );
    const https = parseDockflowLink(
      buildHttpsDockflowLink('https://host.example:8443', 'ui.openPanel', input),
    );
    expect(scheme).toEqual({ path: 'ui.openPanel', input, form: 'scheme' });
    expect(web).toEqual({ path: 'ui.openPanel', input, form: 'scheme' });
    expect(https).toEqual({ path: 'ui.openPanel', input, form: 'https' });
  });

  test('nested, null and unicode input round-trips in one input parameter', () => {
    const input = {
      title: 'Příliš žluťoučký kůň',
      count: 3,
      pinned: true,
      note: null,
      filter: { tags: ['a', 'b'], nested: { depth: 2 } },
      selection: [1, 2],
    };
    const link = buildHttpsDockflowLink('http://127.0.0.1:5173', 'music.setPlaylistTracks', input);
    expect(link.match(/input=/g)).toHaveLength(1);
    expect(parseDockflowLink(link).input).toEqual(input);
    expect(parseDockflowLink(buildDockflowLink('music.setPlaylistTracks', input)).input).toEqual(
      input,
    );
  });

  test('builders refuse secret prefixes and malformed paths', () => {
    expect(() => buildDockflowLink('keychain.getSecret')).toThrow('never linkable');
    expect(() => buildHttpsDockflowLink('https://h.example', 'githubAuth.token')).toThrow(
      'never linkable',
    );
    expect(() => buildDockflowLink('notapath')).toThrow('not an action path');
    expect(() => buildHttpsDockflowLink('ftp://h.example', 'ui.openPanel')).toThrow('http(s)');
  });

  test('web protocol handler registers web+dockflow against the current origin', () => {
    const calls: [string, string][] = [];
    const status = registerWebProtocolHandler(
      { registerProtocolHandler: (scheme, url) => calls.push([scheme, url]) },
      'https://host.example:8443/some/path',
    );
    expect(status).toBe('registered');
    expect(calls).toEqual([['web+dockflow', 'https://host.example:8443/?deepLink=%s']]);
  });

  test('unsupported and refused registration are named, never thrown', () => {
    expect(registerWebProtocolHandler({}, 'https://h.example')).toBe('unsupported');
    expect(
      registerWebProtocolHandler(
        {
          registerProtocolHandler: () => {
            throw new Error('denied');
          },
        },
        'https://h.example',
      ),
    ).toBe('refused');
    expect(
      registerWebProtocolHandler({ registerProtocolHandler: () => {} }, 'not a url'),
    ).toBe('refused');
  });
});
