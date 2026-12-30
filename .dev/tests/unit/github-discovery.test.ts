import { describe, expect, test } from 'bun:test';
import {
  assemblePinnedItemsState,
  inspectSocialPreviewCandidate,
  isPrivateHostname,
  marketplaceQuery,
  nextPinnableCursor,
  normaliseTopic,
  parseImportSource,
  pinnedItemFromNode,
  pinnedItemsProfileUrl,
  planPinnedItemsChange,
  resolveSocialPreviewImageUrl,
  sniffSocialPreviewFormat,
  socialPreviewContentType,
  socialPreviewDimensions,
  socialPreviewDownloadExtension,
  socialPreviewSettingsUrl,
  socialPreviewUploadPlan,
  socialPreviewUrl,
  topicSearchQuery,
  trendingQuery,
  validatePinnedSelection,
  validateSocialPreviewImage,
} from '../../../packages/client/src/lib/github-discovery';

describe('github discovery', () => {
  test('trending query windows + language', () => {
    const now = new Date('2026-12-27T12:00:00Z');
    expect(trendingQuery('day', undefined, now)).toBe('created:>2026-12-26 stars:>10');
    expect(trendingQuery('week', 'TypeScript', now)).toBe(
      'created:>2026-12-20 stars:>10 language:"TypeScript"',
    );
    expect(trendingQuery('month', '  ', now)).toBe('created:>2026-11-27 stars:>10');
  });

  test('marketplace categories + search term', () => {
    expect(marketplaceQuery('actions', undefined)).toBe('topic:github-action');
    expect(marketplaceQuery('ci', 'cache')).toBe(
      'topic:github-action topic:ci cache in:name,description',
    );
    expect(marketplaceQuery('unknown', undefined)).toBe('topic:github-action');
  });

  test('topic normalisation', () => {
    expect(normaliseTopic(' Machine Learning! ')).toBe('machine-learning');
    expect(topicSearchQuery('C++')).toBe('topic:c');
  });

  test('social preview url encodes segments', () => {
    expect(socialPreviewUrl('octo', 'hello world')).toBe(
      'https://opengraph.githubassets.com/1/octo/hello%20world',
    );
  });

  test('social preview format sniffed from magic bytes, not extension', () => {
    expect(
      sniffSocialPreviewFormat(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
      ),
    ).toBe('png');
    expect(sniffSocialPreviewFormat(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(sniffSocialPreviewFormat(new TextEncoder().encode('GIF89a....'))).toBe('gif');
    expect(sniffSocialPreviewFormat(new TextEncoder().encode('GIF87a....'))).toBe('gif');
    expect(sniffSocialPreviewFormat(new TextEncoder().encode('RIFF....WEBP'))).toBeNull();
    expect(sniffSocialPreviewFormat(new Uint8Array([]))).toBeNull();
  });

  test('social preview dimensions parsed from PNG/GIF/JPEG headers', () => {
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
    png.set(new TextEncoder().encode('IHDR'), 12);
    new DataView(png.buffer).setUint32(16, 1280);
    new DataView(png.buffer).setUint32(20, 640);
    expect(socialPreviewDimensions(png)).toEqual({ width: 1280, height: 640 });
    expect(validateSocialPreviewImage(inspectSocialPreviewCandidate(png)).ok).toBe(true);

    const gif = new Uint8Array(10);
    gif.set(new TextEncoder().encode('GIF89a'));
    new DataView(gif.buffer).setUint16(6, 640, true);
    new DataView(gif.buffer).setUint16(8, 320, true);
    expect(socialPreviewDimensions(gif)).toEqual({ width: 640, height: 320 });

    // APP0 segment, then DHT (not a frame), then progressive SOF2.
    const jpeg = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc4, 0x00, 0x04, 0x00, 0x00, 0xff,
      0xc2, 0x00, 0x0b, 0x08, 0x02, 0x80, 0x05, 0x00, 0x01, 0x01, 0x11, 0x00,
    ]);
    expect(socialPreviewDimensions(jpeg)).toEqual({ width: 1280, height: 640 });
    expect(inspectSocialPreviewCandidate(jpeg).format).toBe('jpeg');
  });

  test('social preview validation fails closed on unreadable dimensions', () => {
    const truncatedPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(socialPreviewDimensions(truncatedPng)).toBeNull();
    const verdict = validateSocialPreviewImage(inspectSocialPreviewCandidate(truncatedPng));
    expect(verdict.ok).toBe(false);
    expect(verdict.errors.some((error) => error.includes('dimensions could not be read'))).toBe(
      true,
    );
    // Start-of-scan before any start-of-frame: no dimensions to trust.
    expect(
      socialPreviewDimensions(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x08])),
    ).toBeNull();
    expect(socialPreviewDimensions(new Uint8Array([0xff, 0xd8, 0xff, 0xff, 0xff]))).toBeNull();
    for (const candidate of [
      { format: 'png' as const, byteLength: 1000 },
      { format: 'png' as const, byteLength: 1000, width: Number.NaN, height: 640 },
      { format: 'png' as const, byteLength: 1000, width: 1280.5, height: 640 },
      { format: 'png' as const, byteLength: 1000.5, width: 1280, height: 640 },
    ])
      expect(validateSocialPreviewImage(candidate).ok).toBe(false);
  });

  test('social preview content type and download extension are canonical', () => {
    expect(socialPreviewContentType('png')).toBe('image/png');
    expect(socialPreviewContentType('jpeg')).toBe('image/jpeg');
    expect(socialPreviewContentType('gif')).toBe('image/gif');
    expect(socialPreviewDownloadExtension('image/jpeg')).toBe('jpg');
    expect(socialPreviewDownloadExtension('image/gif')).toBe('gif');
    expect(socialPreviewDownloadExtension('text/html')).toBe('png');
  });

  test('social preview validation accepts a documented-good image', () => {
    const verdict = validateSocialPreviewImage({
      format: 'png',
      byteLength: 240_000,
      width: 1280,
      height: 640,
    });
    expect(verdict.ok).toBe(true);
    expect(verdict.errors).toEqual([]);
    expect(verdict.warnings).toEqual([]);
  });

  test('social preview validation refuses bad format, size and dimensions by name', () => {
    const verdict = validateSocialPreviewImage({
      format: null,
      byteLength: 1_000_000,
      width: 320,
      height: 320,
    });
    expect(verdict.ok).toBe(false);
    expect(verdict.errors.length).toBe(3);
    expect(verdict.warnings.some((warning) => warning.includes('2:1'))).toBe(true);
    expect(
      validateSocialPreviewImage({ format: 'gif', byteLength: 0, width: 1280, height: 640 }).ok,
    ).toBe(false);
  });

  test('social preview upload plan is a fail-closed web handoff', () => {
    expect(socialPreviewSettingsUrl('octo', 'hello world')).toBe(
      'https://github.com/octo/hello%20world/settings',
    );
    const plan = socialPreviewUploadPlan('octo', 'hello', {
      format: 'jpeg',
      byteLength: 900_000,
      width: 640,
      height: 320,
    });
    expect(plan.uploadSupportedViaApi).toBe(false);
    expect(plan.settingsUrl).toBe('https://github.com/octo/hello/settings');
    expect(plan.validation?.ok).toBe(true);
    expect(plan.validation?.warnings.length).toBe(1);
    expect(plan.steps[0]).toContain('https://github.com/octo/hello/settings');
    expect(plan.steps.some((step) => step.includes('Upload an image'))).toBe(true);
    expect(socialPreviewUploadPlan('octo', 'hello').validation).toBeNull();
  });

  test('social preview handoff targets the connected enterprise host', () => {
    const plan = socialPreviewUploadPlan('octo', 'hello', undefined, 'github.example.com');
    expect(plan.settingsUrl).toBe('https://github.example.com/octo/hello/settings');
    expect(plan.steps[0]).toContain('https://github.example.com/octo/hello/settings');
    // Hostname input is normalised, never interpolated raw.
    expect(socialPreviewSettingsUrl('octo', 'hello', 'https://GitHub.Example.com/')).toBe(
      'https://github.example.com/octo/hello/settings',
    );
    expect(() => socialPreviewSettingsUrl('octo', 'hello', 'user@evil.example.com')).toThrow(
      'without credentials',
    );
    expect(() => socialPreviewSettingsUrl('octo', 'hello', '127.0.0.1')).toThrow(
      'loopback or private',
    );
  });

  test('social preview image url resolves per connected host, fail-closed', () => {
    // github.com without a canonical URL keeps the generated fallback.
    expect(resolveSocialPreviewImageUrl({ owner: 'octo', repo: 'hello' })).toBe(
      'https://opengraph.githubassets.com/1/octo/hello',
    );
    // Enterprise without a canonical URL never guesses the github.com
    // endpoint (wrong image + owner/repo leak to github.com).
    expect(
      resolveSocialPreviewImageUrl({
        owner: 'octo',
        repo: 'hello',
        hostname: 'github.example.com',
      }),
    ).toBeNull();
    // Canonical GraphQL URLs on GitHub image hosts / the connected
    // enterprise host are accepted verbatim.
    expect(
      resolveSocialPreviewImageUrl({
        canonicalUrl: 'https://repository-images.githubusercontent.com/123/abc',
        owner: 'octo',
        repo: 'hello',
      }),
    ).toBe('https://repository-images.githubusercontent.com/123/abc');
    expect(
      resolveSocialPreviewImageUrl({
        canonicalUrl: 'https://github.example.com/octo/hello/social-preview.png',
        owner: 'octo',
        repo: 'hello',
        hostname: 'github.example.com',
      }),
    ).toBe('https://github.example.com/octo/hello/social-preview.png');
    // A canonical URL anywhere else is not fetched and not replaced.
    for (const canonicalUrl of [
      'https://evil.example.com/x.png',
      'http://opengraph.githubassets.com/1/octo/hello',
      'https://user:pass@opengraph.githubassets.com/1/octo/hello',
      'https://169.254.169.254/latest/meta-data',
      'not a url',
    ])
      expect(
        resolveSocialPreviewImageUrl({ canonicalUrl, owner: 'octo', repo: 'hello' }),
      ).toBeNull();
  });

  test('private hostnames refused', () => {
    for (const host of [
      'localhost',
      'x.local',
      '10.0.0.5',
      '172.16.1.1',
      '192.168.1.1',
      '127.0.0.1',
      '169.254.1.1',
      '100.64.0.1',
      '::1',
      'fe80::1',
    ])
      expect(isPrivateHostname(host)).toBe(true);
    expect(isPrivateHostname('github.com')).toBe(false);
    expect(isPrivateHostname('8.8.8.8')).toBe(false);
  });

  test('import source validation', () => {
    expect(parseImportSource('https://gitlab.com/group/my repo.git')?.suggestedName).toBe(
      'my-repo',
    );
    expect(parseImportSource('https://bitbucket.org/team/project')?.hostname).toBe('bitbucket.org');
    expect(parseImportSource('http://gitlab.com/a/b')).toBeNull();
    expect(parseImportSource('https://user:pass@gitlab.com/a/b')).toBeNull();
    expect(parseImportSource('https://192.168.1.10/a/b')).toBeNull();
    expect(parseImportSource('https://gitlab.com:8443/a/b')).toBeNull();
    expect(parseImportSource('git@gitlab.com:a/b.git')).toBeNull();
    expect(parseImportSource('https://gitlab.com/')).toBeNull();
    expect(parseImportSource('not a url')).toBeNull();
  });

  test('pin/unpin plan diffs desired set against live state', () => {
    const pinned = [
      { id: 'R1', kind: 'repository' as const, label: 'octo/one', private: false },
      { id: 'R2', kind: 'repository' as const, label: 'octo/two', private: false },
    ];
    const pinnable = [
      { id: 'R3', kind: 'repository' as const, label: 'octo/three', private: false },
    ];
    const plan = planPinnedItemsChange({
      login: 'octo',
      viewerCanChange: true,
      pinned,
      pinnable,
      desiredIds: ['R1', 'R3'],
    });
    expect(plan.ok).toBe(true);
    expect(plan.changeSupportedViaApi).toBe(false);
    expect(plan.toPin.map((item) => item.label)).toEqual(['octo/three']);
    expect(plan.toUnpin.map((item) => item.label)).toEqual(['octo/two']);
    expect(plan.resultingCount).toBe(2);
    expect(plan.resulting.map((item) => item.label)).toEqual(['octo/one', 'octo/three']);
    expect(plan.remainingAfter).toBe(4);
    expect(plan.profileUrl).toBe('https://github.com/octo');
    expect(pinnedItemsProfileUrl('octo', 'ghe.example.com')).toBe('https://ghe.example.com/octo');
    expect(plan.steps.some((step) => step.includes('Customize your pins'))).toBe(true);
    const noop = planPinnedItemsChange({
      login: 'octo',
      viewerCanChange: true,
      pinned,
      pinnable,
      desiredIds: ['R1', 'R2'],
    });
    expect(noop.ok).toBe(true);
    expect(noop.toPin).toEqual([]);
    expect(noop.toUnpin).toEqual([]);
    expect(noop.resulting.map((item) => item.id)).toEqual(['R1', 'R2']);
  });

  test('pin/unpin plan fails closed by name', () => {
    const base = { login: 'octo', pinned: [], pinnable: [] };
    const noPermission = planPinnedItemsChange({
      ...base,
      viewerCanChange: false,
      desiredIds: [],
    });
    expect(noPermission.ok).toBe(false);
    expect(noPermission.errors[0]).toContain('cannot change pinned items');
    const unknown = planPinnedItemsChange({ ...base, viewerCanChange: true, desiredIds: ['Rx'] });
    expect(unknown.ok).toBe(false);
    expect(unknown.errors[0]).toContain('not pinned or pinnable');
    expect(unknown.toPin).toEqual([]);
    const priv = planPinnedItemsChange({
      login: 'octo',
      viewerCanChange: true,
      pinned: [],
      pinnable: [{ id: 'Rp', kind: 'repository', label: 'octo/secret', private: true }],
      desiredIds: ['Rp'],
    });
    expect(priv.ok).toBe(false);
    expect(priv.errors[0]).toContain('Only public items');
    const tooMany = planPinnedItemsChange({
      ...base,
      viewerCanChange: true,
      desiredIds: ['1', '2', '3', '4', '5', '6', '7'],
    });
    expect(tooMany.ok).toBe(false);
  });

  test('pin/unpin plan handoff points at the connected GHES host', () => {
    const plan = planPinnedItemsChange({
      login: 'octo',
      hostname: 'ghe.example.com',
      viewerCanChange: true,
      pinned: [],
      pinnable: [{ id: 'R3', kind: 'repository', label: 'octo/three', private: false }],
      desiredIds: ['R3'],
    });
    expect(plan.ok).toBe(true);
    expect(plan.profileUrl).toBe('https://ghe.example.com/octo');
    expect(plan.steps[0]).toBe('Open https://ghe.example.com/octo');
  });

  test('pinned state assembly maps gist visibility and dedupes pages', () => {
    const repo = {
      __typename: 'Repository',
      id: 'R1',
      nameWithOwner: 'octo/one',
      description: null,
      stargazerCount: 7,
      isPrivate: false,
    };
    const secretGist = {
      __typename: 'Gist',
      id: 'G1',
      name: 'notes',
      description: 'secret',
      isPublic: false,
    };
    expect(pinnedItemFromNode(secretGist)).toEqual({
      id: 'G1',
      kind: 'gist',
      label: 'notes',
      description: 'secret',
      stars: null,
      private: true,
    });
    const state = assemblePinnedItemsState({
      viewerCanChange: true,
      remaining: 99,
      pinnedNodes: [repo, null, repo],
      pinnableNodes: [repo, secretGist, secretGist, null],
    });
    expect(state.pinned.map((item) => item.id)).toEqual(['R1']);
    expect(state.pinnable.map((item) => item.id)).toEqual(['G1']);
    expect(state.remaining).toBe(5);
    const refused = planPinnedItemsChange({
      login: 'octo',
      viewerCanChange: state.viewerCanChange,
      pinned: state.pinned,
      pinnable: state.pinnable,
      desiredIds: ['G1'],
    });
    expect(refused.ok).toBe(false);
    expect(refused.errors).toEqual(['Only public items can be pinned: notes.']);
    expect(refused.resulting).toEqual([]);
  });

  test('pinnable paging follows cursors and stops on repeat or end', () => {
    expect(nextPinnableCursor({ hasNextPage: true, endCursor: 'c2' }, null)).toBe('c2');
    expect(nextPinnableCursor({ hasNextPage: true, endCursor: 'c3' }, 'c2')).toBe('c3');
    expect(nextPinnableCursor({ hasNextPage: true, endCursor: 'c3' }, 'c3')).toBeNull();
    expect(nextPinnableCursor({ hasNextPage: false, endCursor: 'c9' }, 'c3')).toBeNull();
    expect(nextPinnableCursor({ hasNextPage: true, endCursor: null }, 'c3')).toBeNull();
    expect(nextPinnableCursor(null, null)).toBeNull();
  });

  test('pinned selection rules', () => {
    expect(validatePinnedSelection(['a', 'b']).ok).toBe(true);
    expect(validatePinnedSelection(['a', 'a']).ok).toBe(false);
    expect(validatePinnedSelection(['1', '2', '3', '4', '5', '6', '7']).ok).toBe(false);
  });
});
