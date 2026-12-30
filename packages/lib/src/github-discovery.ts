/**
 * Pure helpers for GitHub discovery (Repository parity slice 23,
 * .agents/requirements/github.md §2): Explore/trending/topics/marketplace
 * queries, repository-import source validation, social-preview URL,
 * and pinned-item selection rules. Server + client share these;
 * unit-tested in .dev/tests/unit/github-discovery.test.ts.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { GITHUB_DOTCOM, normalizeGithubHostname } from './github-enterprise';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export type TrendingWindow = 'day' | 'week' | 'month';

export const TRENDING_WINDOWS: Array<{ id: TrendingWindow; label: string; days: number }> = [
  { id: 'day', label: 'Today', days: 1 },
  { id: 'week', label: 'This week', days: 7 },
  { id: 'month', label: 'This month', days: 30 },
];

/**
 * Search query approximating github.com/trending. GitHub exposes no
 * trending API (stars gained in the window is not queryable), so this
 * is repositories created inside the window, ranked by stars — the
 * UI states that plainly.
 */
export function trendingQuery(
  window: TrendingWindow,
  language: string | undefined,
  now: Date,
): string {
  const days = TRENDING_WINDOWS.find((entry) => entry.id === window)?.days ?? 7;
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const date = since.toISOString().slice(0, 10);
  const parts = [`created:>${date}`, 'stars:>10'];
  const lang = language?.trim();
  if (lang) parts.push(`language:${JSON.stringify(lang)}`);
  return parts.join(' ');
}

/** Marketplace categories mapped to repository-search queries. GitHub
 * has no Marketplace API; Actions listings are repositories carrying
 * the github-action topic, which is how the marketplace indexes them. */
export const MARKETPLACE_CATEGORIES: Array<{ id: string; label: string; query: string }> = [
  { id: 'actions', label: 'GitHub Actions', query: 'topic:github-action' },
  { id: 'ci', label: 'Continuous integration', query: 'topic:github-action topic:ci' },
  { id: 'deployment', label: 'Deployment', query: 'topic:github-action topic:deployment' },
  { id: 'security', label: 'Security', query: 'topic:github-action topic:security' },
  { id: 'code-quality', label: 'Code quality', query: 'topic:github-action topic:code-quality' },
  { id: 'apps', label: 'Apps & integrations', query: 'topic:github-app' },
];

export function marketplaceQuery(category: string, search: string | undefined): string {
  const base =
    MARKETPLACE_CATEGORIES.find((entry) => entry.id === category)?.query ?? 'topic:github-action';
  const term = search?.trim().replace(/\s+/g, ' ');
  return term ? `${base} ${term} in:name,description` : base;
}

/** Normalise a topic name to GitHub's topic rules. */
export function normaliseTopic(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

export function topicSearchQuery(topic: string): string {
  return `topic:${normaliseTopic(topic)}`;
}

/** OpenGraph social-preview image URL for a github.com repository. */
export function socialPreviewUrl(owner: string, repo: string): string {
  return `https://opengraph.githubassets.com/1/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
}

/**
 * Resolve the social-preview image URL the server may fetch (PLAN
 * row 60). The GraphQL `openGraphImageUrl` is canonical when present,
 * but it is still remote-supplied input to a server-side fetch, so it
 * is accepted only as credential-free HTTPS on the connected host or
 * a GitHub image host — anything else resolves to null (no image)
 * rather than being fetched or silently replaced. Without a
 * canonical URL, the generated-image fallback exists only on
 * github.com: for a GitHub Enterprise host there is no known
 * generated endpoint, and guessing the github.com one would leak the
 * enterprise owner/repo names to github.com and show a wrong image,
 * so enterprise resolves to null until GraphQL supplies the URL.
 */
export function resolveSocialPreviewImageUrl(input: {
  canonicalUrl?: string | null | undefined;
  owner: string;
  repo: string;
  hostname?: string | undefined;
}): string | null {
  const hostname = normalizeGithubHostname(input.hostname);
  if (input.canonicalUrl) {
    let url: URL;
    try {
      url = new URL(input.canonicalUrl);
    } catch (error) {
      ignoreCaughtError(
        'parse social preview canonical url',
        error,
        'an unparseable canonical URL resolves to no image',
      );
      return null;
    }
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const host = url.host.toLowerCase();
    const allowed =
      host === hostname ||
      host === 'opengraph.githubassets.com' ||
      host.endsWith('.githubusercontent.com') ||
      (hostname === GITHUB_DOTCOM && host === GITHUB_DOTCOM);
    return allowed ? url.toString() : null;
  }
  return hostname === GITHUB_DOTCOM ? socialPreviewUrl(input.owner, input.repo) : null;
}

/**
 * Social-preview upload rules (PLAN row 92). GitHub exposes no REST
 * or GraphQL call to upload/remove a custom social-preview image —
 * GraphQL `Repository.openGraphImageUrl` / `usesCustomOpenGraphImage`
 * are read-only and REST `PATCH /repos/{owner}/{repo}` has no image
 * field — so upload stays a web-settings handoff. This engine makes
 * that handoff honest and prepared instead of a silent no-op: it
 * sniffs the real format from magic bytes, validates the candidate
 * against GitHub's documented limits (PNG/JPG/GIF under 1 MB, at
 * least 640x320, 1280x640 recommended), and returns the exact
 * settings URL + steps. It never claims an upload happened.
 */
export type SocialPreviewFormat = 'png' | 'jpeg' | 'gif';

export const SOCIAL_PREVIEW_LIMITS = {
  /** GitHub documents "under 1 MB"; fail closed at 1,000,000 bytes. */
  maxBytesExclusive: 1_000_000,
  minWidth: 640,
  minHeight: 320,
  recommendedWidth: 1280,
  recommendedHeight: 640,
  formats: ['png', 'jpeg', 'gif'] as const,
} as const;

/** Detect PNG/JPEG/GIF from magic bytes; null for anything else. */
export function sniffSocialPreviewFormat(bytes: Uint8Array): SocialPreviewFormat | null {
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= png.length && png.every((byte, index) => bytes[index] === byte)) return 'png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return 'jpeg';
  const header = String.fromCharCode(...bytes.slice(0, 6));
  if (header === 'GIF87a' || header === 'GIF89a') return 'gif';
  return null;
}

/**
 * Pixel dimensions from the image header (PNG IHDR, GIF logical
 * screen descriptor, JPEG start-of-frame segment); null when the
 * header is truncated or malformed — never a guessed size.
 */
export function socialPreviewDimensions(
  bytes: Uint8Array,
  format: SocialPreviewFormat | null = sniffSocialPreviewFormat(bytes),
): { width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (format === 'png') {
    if (bytes.length < 24) return null;
    const width = view.getUint32(16);
    const height = view.getUint32(20);
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (format === 'gif') {
    if (bytes.length < 10) return null;
    const width = view.getUint16(6, true);
    const height = view.getUint16(8, true);
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (format === 'jpeg') {
    // Walk marker segments until a start-of-frame (SOF0/1/2, not
    // DHT/JPG/DAC); start-of-scan first means no frame header.
    let offset = 2;
    while (offset + 4 <= bytes.length) {
      if (bytes[offset] !== 0xff) return null;
      const marker = bytes[offset + 1] ?? 0;
      if (marker === 0xda || marker === 0xd9) return null;
      const length = view.getUint16(offset + 2);
      if (length < 2 || offset + 2 + length > bytes.length + 2) return null;
      if (marker >= 0xc0 && marker <= 0xc2) {
        if (offset + 9 > bytes.length) return null;
        const height = view.getUint16(offset + 5);
        const width = view.getUint16(offset + 7);
        return width > 0 && height > 0 ? { width, height } : null;
      }
      offset += 2 + length;
    }
    return null;
  }
  return null;
}

/** Hard cap for a fetched preview image body (custom uploads are <1 MB). */
export const SOCIAL_PREVIEW_IMAGE_MAX_BYTES = 2 * 1024 * 1024;

/**
 * Read a fetched social-preview body with a hard byte cap (PLAN row
 * 60). A declared content-length can lie or be absent (chunked), so
 * the cap is enforced while streaming: the moment the running total
 * passes `maxBytes` the stream is cancelled and null is returned,
 * instead of buffering an unbounded body and checking afterwards.
 * Null/empty bodies and read errors also resolve to null (no image).
 */
export async function readSocialPreviewImageBytes(
  body: ReadableStream<Uint8Array> | null,
  maxBytes: number = SOCIAL_PREVIEW_IMAGE_MAX_BYTES,
): Promise<Uint8Array | null> {
  if (!body || !Number.isInteger(maxBytes) || maxBytes <= 0) {
    await body
      ?.cancel()
      .catch((error: unknown) =>
        ignoreCaughtError('cancel social preview body', error, 'body already discarded'),
      );
    return null;
  }
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.length === 0) continue;
      total += value.length;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch (error) {
    ignoreCaughtError(
      'read social preview body',
      error,
      'a failed image read resolves to no image',
    );
    return null;
  } finally {
    reader.releaseLock();
  }
  if (total === 0) return null;
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

export interface SocialPreviewDimensions {
  width: number;
  height: number;
}

const JPEG_SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

function jpegDimensions(bytes: Uint8Array): SocialPreviewDimensions | null {
  // Walk marker segments until a start-of-frame (SOF types above;
  // DHT/JPG/DAC are not frames) or start-of-scan.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;
  while (offset + 3 < bytes.length && bytes[offset] === 0xff) {
    let markerAt = offset + 1;
    while (bytes[markerAt] === 0xff) markerAt += 1;
    const marker = bytes[markerAt] ?? 0;
    offset = markerAt - 1;
    if (offset + 3 >= bytes.length) return null;
    if (marker === 0xda || marker === 0xd9) return null;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      offset += 2;
      continue;
    }
    const segmentLength = view.getUint16(offset + 2);
    if (segmentLength < 2 || offset + 2 + segmentLength > bytes.length) return null;
    if (JPEG_SOF_MARKERS.has(marker)) {
      if (segmentLength < 7) return null;
      const height = view.getUint16(offset + 5);
      const width = view.getUint16(offset + 7);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    offset += 2 + segmentLength;
  }
  return null;
}

/**
 * Read pixel dimensions from the image header itself (PNG IHDR, GIF
 * logical screen descriptor, JPEG start-of-frame), bounds-checked.
 * Returns null for truncated/corrupt headers so callers fail closed
 * instead of trusting a file name, extension or MIME type.
 */
export function socialPreviewDimensions(
  bytes: Uint8Array,
  format: SocialPreviewFormat | null = sniffSocialPreviewFormat(bytes),
): SocialPreviewDimensions | null {
  if (format === 'png') {
    // Signature (8) + IHDR length (4) + "IHDR" (4) + width/height (4+4).
    if (bytes.length < 24) return null;
    if (String.fromCharCode(...bytes.slice(12, 16)) !== 'IHDR') return null;
    if (bytes[11] !== 13) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const width = view.getUint32(16);
    const height = view.getUint32(20);
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (format === 'gif') {
    if (bytes.length < 10) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const width = view.getUint16(6, true);
    const height = view.getUint16(8, true);
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (format === 'jpeg') return jpegDimensions(bytes);
  return null;
}


export interface SocialPreviewCandidate {
  format: SocialPreviewFormat | null;
  byteLength: number;
  width?: number | undefined;
  height?: number | undefined;
}

/** Candidate built purely from file bytes: format + header dimensions. */
export function inspectSocialPreviewCandidate(bytes: Uint8Array): SocialPreviewCandidate {
  const format = sniffSocialPreviewFormat(bytes);
  const dimensions = socialPreviewDimensions(bytes, format);
  return {
    format,
    byteLength: bytes.length,
    width: dimensions?.width,
    height: dimensions?.height,
  };
}

/** Canonical MIME type for a sniffed format; never trust a header. */
export function socialPreviewContentType(format: SocialPreviewFormat): string {
  return format === 'jpeg' ? 'image/jpeg' : `image/${format}`;
}

/** Download extension matching a canonical social-preview MIME type. */
export function socialPreviewDownloadExtension(contentType: string): 'png' | 'jpg' | 'gif' {
  if (contentType === 'image/jpeg') return 'jpg';
  if (contentType === 'image/gif') return 'gif';
  return 'png';
}

export interface SocialPreviewValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

/** Validate a candidate image against GitHub's documented limits. */
export function validateSocialPreviewImage(
  candidate: SocialPreviewCandidate,
): SocialPreviewValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!candidate.format)
    errors.push('Image must be a PNG, JPG or GIF file (detected from its contents).');
  if (!Number.isInteger(candidate.byteLength) || candidate.byteLength <= 0)
    errors.push('Image file is empty.');
  else if (candidate.byteLength >= SOCIAL_PREVIEW_LIMITS.maxBytesExclusive)
    errors.push(
      `Image is ${candidate.byteLength} bytes; GitHub requires under 1 MB (${SOCIAL_PREVIEW_LIMITS.maxBytesExclusive} bytes).`,
    );
  const { width, height } = candidate;
  if (
    width === undefined ||
    height === undefined ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0
  ) {
    // Fail closed: an unreadable/corrupt header must not be handed off
    // as "valid" just because its magic bytes and size looked right.
    errors.push(
      `Image dimensions could not be read; GitHub requires at least ${SOCIAL_PREVIEW_LIMITS.minWidth}x${SOCIAL_PREVIEW_LIMITS.minHeight}, ideally ${SOCIAL_PREVIEW_LIMITS.recommendedWidth}x${SOCIAL_PREVIEW_LIMITS.recommendedHeight}.`,
    );
  } else {
    if (width < SOCIAL_PREVIEW_LIMITS.minWidth || height < SOCIAL_PREVIEW_LIMITS.minHeight)
      errors.push(
        `Image is ${width}x${height}; GitHub recommends at least ${SOCIAL_PREVIEW_LIMITS.minWidth}x${SOCIAL_PREVIEW_LIMITS.minHeight}.`,
      );
    else if (
      width < SOCIAL_PREVIEW_LIMITS.recommendedWidth ||
      height < SOCIAL_PREVIEW_LIMITS.recommendedHeight
    )
      warnings.push(
        `Image is ${width}x${height}; ${SOCIAL_PREVIEW_LIMITS.recommendedWidth}x${SOCIAL_PREVIEW_LIMITS.recommendedHeight} renders best.`,
      );
    if (Math.abs(width / height - 2) > 0.01)
      warnings.push(`Image is ${width}x${height}, not the 2:1 social-preview shape.`);
  }
  return { ok: errors.length === 0, errors, warnings };
}

/**
 * Repository settings page carrying the Social preview section, on
 * the connected host (github.com or GHES). The hostname is normalised
 * through the enterprise engine, so a value carrying credentials, a
 * path or a private/loopback literal is refused instead of being
 * interpolated into the handoff URL.
 */
export function socialPreviewSettingsUrl(
  owner: string,
  repo: string,
  hostname = 'github.com',
): string {
  const host = normalizeGithubHostname(hostname);
  return `https://${host}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/settings`;
}

export interface SocialPreviewUploadPlan {
  /** Always false: no public GitHub API uploads this image. */
  uploadSupportedViaApi: false;
  reason: string;
  settingsUrl: string;
  validation: SocialPreviewValidation | null;
  steps: string[];
}

/**
 * Prepared, fail-closed upload handoff: validation verdict plus the
 * exact web steps. `validation.ok === false` means do not upload yet.
 */
export function socialPreviewUploadPlan(
  owner: string,
  repo: string,
  candidate?: SocialPreviewCandidate,
  hostname = 'github.com',
): SocialPreviewUploadPlan {
  const settingsUrl = socialPreviewSettingsUrl(owner, repo, hostname);
  return {
    uploadSupportedViaApi: false,
    reason:
      'GitHub exposes no REST or GraphQL API to upload a custom social-preview image; upload is web-settings only.',
    settingsUrl,
    validation: candidate ? validateSocialPreviewImage(candidate) : null,
    steps: [
      `Open ${settingsUrl}`,
      'Under "Social preview", click Edit, then "Upload an image...".',
      'Pick the validated PNG/JPG/GIF file (under 1 MB, ideally 1280x640).',
      'To remove a custom image instead, use "Remove image" in the same section.',
    ],
  };
}

/** True for hostnames/IPs that must never be fetched server-side. */
export function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (host === '::1' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd'))
    return true;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

export interface ImportSource {
  url: string;
  hostname: string;
  suggestedName: string;
}

/**
 * Validate an external git source URL for repository import. HTTPS
 * only, no embedded credentials (they travel via askpass env), no
 * private hosts, default port only. Returns null + reason via throw
 * message in `parseImportSourceOrThrow` callers; here null = invalid.
 */
export function parseImportSource(raw: string): ImportSource | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch (error) {
    ignoreCaughtError(
      'parse import source',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== '443') return null;
  if (!url.hostname.includes('.') || isPrivateHostname(url.hostname)) return null;
  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.length === 0) return null;
  const last = decodeURIComponent(segments[segments.length - 1] ?? '');
  const suggestedName = last
    .replace(/\.git$/i, '')
    .replace(/[^A-Za-z0-9_.-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  if (!suggestedName || suggestedName === '.' || suggestedName === '..') return null;
  url.search = '';
  url.hash = '';
  return { url: url.toString(), hostname: url.hostname, suggestedName };
}

/** Pinned-item selection rules (max six, public repos/gists). */
export const MAX_PINNED_ITEMS = 6;

export function validatePinnedSelection(ids: string[]): { ok: boolean; reason: string | null } {
  const unique = [...new Set(ids)];
  if (unique.length !== ids.length) return { ok: false, reason: 'Duplicate pinned items.' };
  if (ids.length > MAX_PINNED_ITEMS)
    return { ok: false, reason: `At most ${MAX_PINNED_ITEMS} items can be pinned.` };
  return { ok: true, reason: null };
}

export interface PinnedItemRef {
  id: string;
  kind: 'repository' | 'gist';
  label: string;
  private: boolean;
}

export interface PinnedItemDetail extends PinnedItemRef {
  description: string | null;
  stars: number | null;
}

/** Raw GraphQL `pinnedItems`/`pinnableItems` node (Repository or Gist). */
export interface PinnedItemNode {
  __typename: string;
  id: string;
  nameWithOwner?: string | undefined;
  name?: string | undefined;
  description: string | null;
  stargazerCount?: number | undefined;
  isPrivate?: boolean | undefined;
  /** Gists carry visibility as `isPublic`, repositories as `isPrivate`. */
  isPublic?: boolean | undefined;
}

/**
 * Map one GraphQL node to a pinned-item ref. A gist is private exactly
 * when `isPublic` is false — without this a secret gist read as public
 * and passed the public-only pin rule.
 */
export function pinnedItemFromNode(node: PinnedItemNode): PinnedItemDetail {
  const gist = node.__typename === 'Gist';
  return {
    id: node.id,
    kind: gist ? 'gist' : 'repository',
    label: node.nameWithOwner ?? node.name ?? node.id,
    description: node.description,
    stars: node.stargazerCount ?? null,
    private: gist ? node.isPublic === false : (node.isPrivate ?? false),
  };
}

export interface PinnedItemsState {
  viewerCanChange: boolean;
  remaining: number;
  pinned: PinnedItemDetail[];
  pinnable: PinnedItemDetail[];
}

/**
 * Assemble live pinned state from every fetched page: null nodes drop,
 * duplicate ids keep their first occurrence (page overlap), pinned
 * items leave the pinnable list, and `remaining` clamps into
 * [0, MAX_PINNED_ITEMS] so a stale GraphQL count cannot offer slots
 * GitHub will refuse.
 */
export function assemblePinnedItemsState(input: {
  viewerCanChange: boolean;
  remaining: number;
  pinnedNodes: Array<PinnedItemNode | null>;
  pinnableNodes: Array<PinnedItemNode | null>;
}): PinnedItemsState {
  const dedupe = (nodes: Array<PinnedItemNode | null>): PinnedItemDetail[] => {
    const seen = new Set<string>();
    const items: PinnedItemDetail[] = [];
    for (const node of nodes) {
      if (!node || seen.has(node.id)) continue;
      seen.add(node.id);
      items.push(pinnedItemFromNode(node));
    }
    return items;
  };
  const pinned = dedupe(input.pinnedNodes);
  const pinnedIds = new Set(pinned.map((item) => item.id));
  return {
    viewerCanChange: input.viewerCanChange,
    remaining: Math.max(
      0,
      Math.min(MAX_PINNED_ITEMS - pinned.length, Math.trunc(input.remaining) || 0),
    ),
    pinned,
    pinnable: dedupe(input.pinnableNodes).filter((item) => !pinnedIds.has(item.id)),
  };
}

/**
 * Next `pinnableItems` cursor, or null when paging is done. A repeated
 * cursor ends paging instead of looping on the same page forever, so a
 * desired item past the first 100 pinnable items is found by paging
 * rather than refused as unknown.
 */
export function nextPinnableCursor(
  pageInfo: { hasNextPage: boolean; endCursor: string | null } | null | undefined,
  previousCursor: string | null,
): string | null {
  if (!pageInfo?.hasNextPage || !pageInfo.endCursor) return null;
  return pageInfo.endCursor === previousCursor ? null : pageInfo.endCursor;
}

export interface PinnedItemsChangePlan {
  /** Always false: GraphQL reads pins but exposes no pin mutation. */
  changeSupportedViaApi: false;
  ok: boolean;
  errors: string[];
  reason: string;
  profileUrl: string;
  toPin: PinnedItemRef[];
  toUnpin: PinnedItemRef[];
  /** Desired pinned set in the caller's order (the order pins render). */
  resulting: PinnedItemRef[];
  resultingCount: number;
  /** Slots left after the change: MAX_PINNED_ITEMS - resultingCount. */
  remainingAfter: number;
  steps: string[];
}

/** Profile page carrying "Customize your pins" (org: profile settings). */
export function pinnedItemsProfileUrl(login: string, hostname = 'github.com'): string {
  return `https://${hostname}/${encodeURIComponent(login)}`;
}

/**
 * Prepared, fail-closed pin/unpin handoff (PLAN row 89). GitHub
 * GraphQL exposes `pinnedItems`/`pinnableItems`/
 * `viewerCanChangePinnedItems`/`pinnedItemsRemaining` read-only —
 * there is no mutation to change pins, so this validates the desired
 * selection against the live state (viewer may change, at most six,
 * every id currently pinned or pinnable, public items only) and
 * returns the exact pin/unpin diff plus web steps. It never claims
 * a pin changed.
 */
export function planPinnedItemsChange(input: {
  login: string;
  hostname?: string | undefined;
  viewerCanChange: boolean;
  pinned: PinnedItemRef[];
  pinnable: PinnedItemRef[];
  desiredIds: string[];
}): PinnedItemsChangePlan {
  const profileUrl = pinnedItemsProfileUrl(input.login, input.hostname);
  const errors: string[] = [];
  if (!input.viewerCanChange)
    errors.push(`The signed-in viewer cannot change pinned items for ${input.login}.`);
  const selection = validatePinnedSelection(input.desiredIds);
  if (!selection.ok && selection.reason) errors.push(selection.reason);
  const known = new Map([...input.pinned, ...input.pinnable].map((item) => [item.id, item]));
  for (const id of input.desiredIds) {
    const item = known.get(id);
    if (!item) errors.push(`Item ${id} is not pinned or pinnable for ${input.login}.`);
    else if (item.private) errors.push(`Only public items can be pinned: ${item.label}.`);
  }
  const desired = new Set(input.desiredIds);
  const pinnedIds = new Set(input.pinned.map((item) => item.id));
  const toPin = input.desiredIds
    .filter((id) => !pinnedIds.has(id))
    .map((id) => known.get(id))
    .filter((item): item is PinnedItemRef => item != null);
  const toUnpin = input.pinned.filter((item) => !desired.has(item.id));
  const resulting = input.desiredIds
    .map((id) => known.get(id))
    .filter((item): item is PinnedItemRef => item != null);
  const ok = errors.length === 0;
  return {
    changeSupportedViaApi: false,
    ok,
    errors,
    reason:
      'GitHub GraphQL exposes pinned/pinnable items but no mutation to change pins; pinning is web-only.',
    profileUrl,
    toPin: ok ? toPin : [],
    toUnpin: ok ? toUnpin : [],
    resulting: ok ? resulting : [],
    resultingCount: input.desiredIds.length,
    remainingAfter: Math.max(0, MAX_PINNED_ITEMS - input.desiredIds.length),
    steps: ok
      ? [
          `Open ${profileUrl}`,
          'Click "Customize your pins".',
          ...toPin.map((item) => `Select ${item.label} to pin it.`),
          ...toUnpin.map((item) => `Deselect ${item.label} to unpin it.`),
          'Save the selection; at most six public repositories/gists stay pinned.',
        ]
      : [],
  };
}
