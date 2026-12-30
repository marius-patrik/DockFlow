export type TrendingWindow = 'day' | 'week' | 'month';

export const TRENDING_WINDOWS: Array<{ id: TrendingWindow; label: string; days: number }> = [
  { id: 'day', label: 'Today', days: 1 },
  { id: 'week', label: 'This week', days: 7 },
  { id: 'month', label: 'This month', days: 30 },
];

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

export interface SocialPreviewUploadPlan {
  /** Always false: no public GitHub API uploads this image. */
  uploadSupportedViaApi: false;
  reason: string;
  settingsUrl: string;
  validation: SocialPreviewValidation | null;
  steps: string[];
}

export interface ImportSource {
  url: string;
  hostname: string;
  suggestedName: string;
}

/** Pinned-item selection rules (max six, public repos/gists). */
export const MAX_PINNED_ITEMS = 6;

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
