import { describe, expect, test } from 'bun:test';
import { activeExtensions } from '../../../packages/client/src/lib/active-extensions';
import { buildMetadataRequest } from '../../../packages/client/src/lib/build-metadata-request';
import { buildSourceUrl } from '../../../packages/client/src/lib/build-source-url';
import { extractMetadataCandidates } from '../../../packages/client/src/lib/extract-metadata-candidates';
import { isRemoteCode } from '../../../packages/client/src/lib/is-remote-code';
import { matchExtensions } from '../../../packages/client/src/lib/match-extensions';
import { mediaSessionMetadata } from '../../../packages/client/src/lib/media-session-metadata';
import { mediaSessionPosition } from '../../../packages/client/src/lib/media-session-position';
import { normalizeExtensionState } from '../../../packages/client/src/lib/normalize-extension-state';
import { normalizeRemoteCommand } from '../../../packages/client/src/lib/normalize-remote-command';
import { remoteCodeFromBytes } from '../../../packages/client/src/lib/remote-code-from-bytes';
import { resolvePlaylistWithExtension } from '../../../packages/client/src/lib/resolve-playlist-with-extension';
import { validateExtensionManifest } from '../../../packages/client/src/lib/validate-extension-manifest';
import { validateFilterChain } from '../../../packages/client/src/lib/validate-filter-chain';
import {
  BUILTIN_EXTENSIONS,
  VIDEO_CONTROL_ACTIONS,
} from '../../../packages/client/src/lib/video-extensions';

describe('video extension manifests (§25)', () => {
  test('valid playlist parser, metadata, source and filter manifests', () => {
    const parser = validateExtensionManifest({
      id: 'example-feed',
      name: 'Example feed',
      version: '1.2.3',
      kind: 'playlist-parser',
      match: { hosts: ['example.com'] },
      playlist: { format: 'json', itemsPath: 'data.items', urlField: 'stream' },
    });
    expect(parser.ok).toBe(true);
    expect(parser.extension?.playlist?.itemsPath).toBe('data.items');
    const metadata = validateExtensionManifest({
      id: 'poster-db',
      name: 'Poster DB',
      version: '0.1.0',
      kind: 'metadata-fetcher',
      metadata: {
        endpoint: 'https://api.example.com/find?title={title}&y={year}',
        provides: 'poster',
      },
    });
    expect(metadata.ok).toBe(true);
    expect(
      buildMetadataRequest(metadata.extension!, { title: 'Amélie & Co', year: 2001 }),
    ).toContain('title=Am%C3%A9lie%20%26%20Co&y=2001');
    const source = validateExtensionManifest({
      id: 'search-source',
      name: 'Search',
      version: '1.0.0',
      kind: 'source',
      source: { urlTemplate: 'https://example.com/watch?q={query}' },
    });
    expect(buildSourceUrl(source.extension!, 'a b')).toBe('https://example.com/watch?q=a%20b');
  });

  test('refuses credentials, non-http templates, missing placeholders and junk', () => {
    for (const manifest of [
      {
        id: 'x1',
        name: 'X',
        version: '1.0.0',
        kind: 'metadata-fetcher',
        metadata: { endpoint: 'https://user:pass@example.com/?t={title}', provides: 'both' },
      },
      {
        id: 'x2',
        name: 'X',
        version: '1.0.0',
        kind: 'source',
        source: { urlTemplate: 'file:///etc/passwd?q={query}' },
      },
      {
        id: 'x3',
        name: 'X',
        version: '1.0.0',
        kind: 'source',
        source: { urlTemplate: 'https://example.com/watch' },
      },
      { id: 'Bad Id', name: 'X', version: 'v1', kind: 'nope' },
      null,
      'junk',
      42,
    ]) {
      const checked = validateExtensionManifest(manifest);
      expect(checked.ok).toBe(false);
      expect(checked.errors.length).toBeGreaterThan(0);
    }
  });

  test('filter allowlist refuses file-access filters and shell characters', () => {
    expect(validateFilterChain('eq=brightness=0.05,hue=s=0').ok).toBe(true);
    for (const chain of [
      'movie=/etc/passwd',
      'subtitles=/tmp/x.srt',
      'eq=brightness=0.1;rm',
      'drawtext=text=$(id)',
      '',
      'unknownfilter=1',
    ])
      expect(validateFilterChain(chain).ok).toBe(false);
    for (const ext of BUILTIN_EXTENSIONS.filter((entry) => entry.kind === 'filter'))
      expect(validateFilterChain(ext.filter?.chain).ok).toBe(true);
  });

  test('state normalisation repairs junk, dedupes, honours disabled built-ins', () => {
    const state = normalizeExtensionState({
      userExtensions: [
        { id: 'mine', name: 'Mine', version: '1.0.0', kind: 'filter', filter: { chain: 'negate' } },
        {
          id: 'mine',
          name: 'Mine v2',
          version: '2.0.0',
          kind: 'filter',
          filter: { chain: 'hue=s=0' },
        },
        { bogus: true },
      ],
      disabledBuiltinIds: ['dockflow-mono', 'dockflow-filter-mono', 42],
    });
    expect(state.userExtensions).toHaveLength(1);
    expect(state.userExtensions[0]?.name).toBe('Mine v2');
    expect(state.disabledBuiltinIds).toEqual(['dockflow-filter-mono']);
    expect(activeExtensions(state).some((ext) => ext.id === 'dockflow-filter-mono')).toBe(false);
    expect(normalizeExtensionState('junk')).toEqual({ userExtensions: [], disabledBuiltinIds: [] });
  });

  test('matcher specificity: host beats suffix beats substring', () => {
    const state = normalizeExtensionState({
      userExtensions: [
        {
          id: 'host-feed',
          name: 'Host feed',
          version: '1.0.0',
          kind: 'playlist-parser',
          match: { hosts: ['example.com'] },
          playlist: { format: 'json' },
        },
      ],
    });
    const matched = matchExtensions(activeExtensions(state), 'https://example.com/feed.xml');
    expect(matched[0]?.id).toBe('host-feed');
    expect(matched.some((ext) => ext.id === 'dockflow-rss-feed')).toBe(true);
    expect(matchExtensions(activeExtensions(state), 'file:///tmp/feed.xml')).toEqual([]);
    expect(matchExtensions(activeExtensions(state), 'not a url')).toEqual([]);
  });

  test('playlist resolution: RSS, JSON path, M3U titles, PLS order, unsafe dropped', () => {
    const rss = BUILTIN_EXTENSIONS.find((ext) => ext.id === 'dockflow-rss-feed')!;
    const feed = `<rss><channel><title>F</title>
      <item><title>Ep 1</title><enclosure url="https://cdn.example.com/1.mp4"/></item>
      <item><title>Bad</title><enclosure url="file:///etc/passwd"/></item></channel></rss>`;
    expect(resolvePlaylistWithExtension(rss, feed, 'https://example.com/feed.xml')).toEqual([
      { title: 'Ep 1', url: 'https://cdn.example.com/1.mp4' },
    ]);
    const json = validateExtensionManifest({
      id: 'json-feed',
      name: 'J',
      version: '1.0.0',
      kind: 'playlist-parser',
      match: { hosts: ['example.com'] },
      playlist: { format: 'json', itemsPath: 'data', urlField: 'stream', titleField: 'name' },
    }).extension!;
    expect(
      resolvePlaylistWithExtension(
        json,
        JSON.stringify({
          data: [
            { name: 'A', stream: '/a.mp4' },
            { name: 'B', stream: 'javascript:x' },
          ],
        }),
        'https://example.com/list.json',
      ),
    ).toEqual([{ title: 'A', url: 'https://example.com/a.mp4' }]);
    const m3u = BUILTIN_EXTENSIONS.find((ext) => ext.id === 'dockflow-m3u-playlist')!;
    expect(
      resolvePlaylistWithExtension(
        m3u,
        '#EXTM3U\n#EXTINF:-1,First\nhttps://example.com/1.ts\nhttps://example.com/2.ts\n',
        'https://example.com/list.m3u',
      ).map((item) => item.title),
    ).toEqual(['First', 'https://example.com/2.ts']);
    const pls = { ...m3u, playlist: { format: 'pls' as const } };
    expect(
      resolvePlaylistWithExtension(
        pls,
        '[playlist]\nFile2=https://example.com/2\nTitle2=Two\nFile1=https://example.com/1\n',
        'https://example.com/list.pls',
      ).map((item) => item.title),
    ).toEqual(['https://example.com/1', 'Two']);
  });

  test('metadata candidates split posters and subtitles', () => {
    const found = extractMetadataCandidates(
      '{"poster":"https://img.example.com/p.jpg","subs":"https://example.com/en.srt","x":"https://example.com/page"}',
      'https://example.com/',
    );
    expect(found.posters).toEqual(['https://img.example.com/p.jpg']);
    expect(found.subtitles).toEqual(['https://example.com/en.srt']);
  });
});

describe('video control surface (§25)', () => {
  test('every control action has a unique rebindable command id', () => {
    const ids = VIDEO_CONTROL_ACTIONS.map((action) => action.commandId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.startsWith('video.'))).toBe(true);
    expect(
      VIDEO_CONTROL_ACTIONS.some((action) => action.mediaSessionAction === 'seekforward'),
    ).toBe(true);
  });

  test('media session builders clamp and refuse unknown duration', () => {
    expect(mediaSessionMetadata({ title: 'Film', artworkUrl: 'https://x/p.jpg' }).artwork).toEqual([
      { src: 'https://x/p.jpg' },
    ]);
    expect(mediaSessionPosition({ duration: 100, position: 140, rate: 1.5 })).toEqual({
      duration: 100,
      playbackRate: 1.5,
      position: 100,
    });
    expect(mediaSessionPosition({ duration: Number.NaN, position: 0, rate: 1 })).toBeNull();
    expect(mediaSessionPosition({ duration: 0, position: 0, rate: 1 })).toBeNull();
  });

  test('remote commands normalise, clamp and refuse junk', () => {
    expect(normalizeRemoteCommand({ kind: 'toggle' })).toEqual({ kind: 'toggle', value: null });
    expect(normalizeRemoteCommand({ kind: 'volume', value: 2 })).toEqual({
      kind: 'volume',
      value: 1,
    });
    expect(normalizeRemoteCommand({ kind: 'seek-to', value: -5 })).toEqual({
      kind: 'seek-to',
      value: 0,
    });
    expect(normalizeRemoteCommand({ kind: 'seek-forward' })).toEqual({
      kind: 'seek-forward',
      value: 10,
    });
    expect(normalizeRemoteCommand({ kind: 'delete-library' })).toBeNull();
    expect(normalizeRemoteCommand({ kind: 'volume' })).toBeNull();
    expect(normalizeRemoteCommand(null)).toBeNull();
  });

  test('pairing codes use the unambiguous alphabet', () => {
    const code = remoteCodeFromBytes(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]));
    expect(code).toHaveLength(8);
    expect(isRemoteCode(code)).toBe(true);
    expect(isRemoteCode('O0IL1234')).toBe(false);
    expect(isRemoteCode('short')).toBe(false);
  });
});

describe('video omnibar verbs (§25)', () => {
  test('transport verbs and numeric forms parse, junk does not', async () => {
    const { parseVideoOmnibarCommand } = await import(
      '../../../packages/client/src/lib/parse-video-omnibar-command'
    );
    expect(parseVideoOmnibarCommand('pause')).toEqual({ actionId: 'play-pause', value: null });
    expect(parseVideoOmnibarCommand('seek +30')).toEqual({ actionId: 'seek-forward', value: 30 });
    expect(parseVideoOmnibarCommand('seek -10s')).toEqual({ actionId: 'seek-back', value: 10 });
    expect(parseVideoOmnibarCommand('volume 50')).toEqual({ actionId: 'volume-set', value: 0.5 });
    expect(parseVideoOmnibarCommand('rate 1.5x')).toEqual({ actionId: 'rate-set', value: 1.5 });
    expect(parseVideoOmnibarCommand('next')).toEqual({ actionId: 'next', value: null });
    expect(parseVideoOmnibarCommand('delete everything')).toBeNull();
    expect(parseVideoOmnibarCommand('')).toBeNull();
  });
});
