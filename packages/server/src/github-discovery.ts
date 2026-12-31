import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { githubCloneUrl } from '@dockflow/client/lib/github-clone-url';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import {
  assemblePinnedItemsState,
  isPrivateHostname,
  marketplaceQuery,
  nextPinnableCursor,
  normaliseTopic,
  type PinnedItemNode,
  parseImportSource,
  pinnedItemsProfileUrl,
  planPinnedItemsChange,
  readSocialPreviewImageBytes,
  resolveSocialPreviewImageUrl,
  sniffSocialPreviewFormat,
  socialPreviewContentType,
  socialPreviewUploadPlan,
  trendingQuery,
} from '@dockflow/plugin-forge/functions/github-discovery';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { fetchUpstreamStream } from './fetch-upstream';
import { githubClient, ownerRepoInput, pageInput, runGithub } from './github';
import { getStoredGitHubConnection } from './github-auth';
import { hostProcedure, protectedProcedure } from './procedure';
import { providerAccessToken } from './provider-access-token';
import { WORKSPACE_ROOT } from './workspace-path';

/**
 * GitHub discovery procedures (Repository parity slice 23,
 * .agents/requirements/github.md §2): Explore (trending approximation +
 * featured topics), topics browse, Marketplace (Actions/apps via
 * repository search — GitHub has no Marketplace API), repository
 * import (the Source Imports API is retired, so the server
 * mirror-clones the source and mirror-pushes into a new repository;
 * credentials travel via askpass env only), social-preview image,
 * and pinned/pinnable items (GraphQL exposes no pin mutation, so
 * that state is reported plainly). Auto-projected as MCP tools.
 */

const loginInput = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9-]+$/, 'Invalid GitHub login');
const repoNameInput = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9_.-]+$/, 'Invalid GitHub repository')
  .refine((value) => value !== '.' && value !== '..', 'Invalid GitHub repository');

type SearchRepo = {
  id: number;
  full_name: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  private: boolean;
  topics?: string[];
  updated_at: string;
  owner: { login: string; avatar_url: string } | null;
};

const mapSearchRepo = (repo: SearchRepo) => ({
  id: repo.id,
  fullName: repo.full_name,
  description: repo.description,
  language: repo.language,
  stars: repo.stargazers_count,
  forks: repo.forks_count,
  private: repo.private,
  topics: repo.topics ?? [],
  updatedAt: repo.updated_at,
  owner: repo.owner ? { login: repo.owner.login, avatarUrl: repo.owner.avatar_url } : null,
});

async function githubToken(
  headers: Headers,
  userId: string,
): Promise<{ token: string; hostname: string }> {
  try {
    return { token: await providerAccessToken(headers, 'github'), hostname: 'github.com' };
  } catch {
    const stored = await getStoredGitHubConnection(userId);
    if (!stored)
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message: 'GitHub is not connected. Use Connect GitHub (device code) first.',
      });
    return stored;
  }
}

function gitBinary(): string {
  const bundled = path.join(WORKSPACE_ROOT, 'node_modules', 'dugite', 'git', 'bin', 'git');
  return existsSync(bundled) ? bundled : 'git';
}

interface GitResult {
  stdout: string;
  stderr: string;
  ok: boolean;
}

function git(
  args: string[],
  options: { cwd?: string; env?: Record<string, string> } = {},
): Promise<GitResult> {
  return new Promise((resolve) => {
    execFile(
      gitBinary(),
      args,
      {
        cwd: options.cwd,
        timeout: 600_000,
        maxBuffer: 16 * 1024 * 1024,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...options.env },
      },
      (error, stdout, stderr) => {
        resolve({ stdout: stdout ?? '', stderr: stderr ?? '', ok: !error });
      },
    );
  });
}

/** Askpass helper echoing env credentials; never argv/URL/config. */
async function askpassEnv(
  dir: string,
  name: string,
  username: string,
  password: string,
): Promise<Record<string, string>> {
  const script = path.join(dir, `${name}.sh`);
  await writeFile(
    script,
    '#!/bin/sh\ncase "$1" in *sername*) echo "$DOCKFLOW_ASK_USER" ;; *) echo "$DOCKFLOW_ASK_PASS" ;; esac\n',
    { encoding: 'utf8', mode: 0o700 },
  );
  return { GIT_ASKPASS: script, DOCKFLOW_ASK_USER: username, DOCKFLOW_ASK_PASS: password };
}

/** Reject source hosts resolving to private addresses (SSRF guard). */
async function assertPublicHost(hostname: string): Promise<void> {
  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(hostname, { all: true });
  } catch {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Cannot resolve ${hostname}.` });
  }
  if (addresses.length === 0 || addresses.some((entry) => isPrivateHostname(entry.address)))
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Import source must be a public HTTPS git host.',
    });
}

type PinnedProfile = {
  viewerCanChangePinnedItems: boolean;
  pinnedItemsRemaining: number;
  pinnedItems: { nodes: Array<PinnedItemNode | null> };
  pinnableItems: {
    totalCount: number;
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
    nodes: Array<PinnedItemNode | null>;
  };
};

/**
 * Live pinned/pinnable state for a user/org profile (GraphQL read).
 * `pinnableItems` pages by cursor until exhausted — a desired item
 * past the first 100 is found, not refused as unknown — and a missing
 * profile fails closed by name instead of dereferencing null.
 */
async function fetchPinnedItems(
  octokit: Awaited<ReturnType<typeof githubClient>>,
  login: string,
  org: boolean,
) {
  const root = org ? 'organization' : 'user';
  const nodeFields = `
    __typename
    ... on Repository { id nameWithOwner description stargazerCount isPrivate }
    ... on Gist { id name description isPublic }`;
  const pinnableNodes: Array<PinnedItemNode | null> = [];
  let cursor: string | null = null;
  let profile: PinnedProfile | null = null;
  do {
    const data = await runGithub(() =>
      octokit.graphql<Record<string, unknown>>(
        `query($login: String!, $cursor: String) {
          ${root}(login: $login) {
            viewerCanChangePinnedItems
            pinnedItemsRemaining
            pinnedItems(first: 6) { nodes { ${nodeFields} } }
            pinnableItems(first: 100, after: $cursor) {
              totalCount
              pageInfo { hasNextPage endCursor }
              nodes { ${nodeFields} }
            }
          }
        }`,
        { login, cursor },
      ),
    );
    profile = data[root] as PinnedProfile | null;
    if (!profile)
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: `No GitHub ${org ? 'organisation' : 'user'} named ${login}.`,
      });
    pinnableNodes.push(...profile.pinnableItems.nodes);
    cursor = nextPinnableCursor(profile.pinnableItems.pageInfo, cursor);
  } while (cursor);
  return assemblePinnedItemsState({
    viewerCanChange: profile.viewerCanChangePinnedItems,
    remaining: profile.pinnedItemsRemaining,
    pinnedNodes: profile.pinnedItems.nodes,
    pinnableNodes,
  });
}

/**
 * Connected GitHub host for profile handoffs, mirroring githubClient:
 * a linked provider token is github.com; the stored device-flow/PAT
 * connection carries its own (possibly GHES) hostname.
 */
async function githubHostname(headers: Headers, userId: string): Promise<string> {
  try {
    await providerAccessToken(headers, 'github');
    return 'github.com';
  } catch (error) {
    ignoreCaughtError(
      'github hostname for pinned items',
      error,
      'no linked provider token means the stored connection carries the host',
    );
    return (await getStoredGitHubConnection(userId))?.hostname ?? 'github.com';
  }
}

export const githubDiscoveryProcedures = {
  /** Explore: trending approximation + featured topics. */
  githubExplore: protectedProcedure
    .input(
      z.object({
        window: z.enum(['day', 'week', 'month']).default('week'),
        language: z.string().trim().max(50).optional(),
        ...pageInput,
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const q = trendingQuery(input.window, input.language, new Date());
      const [trending, topics] = await Promise.allSettled([
        runGithub(() =>
          octokit.rest.search.repos({
            q,
            sort: 'stars',
            order: 'desc',
            page: input.page,
            per_page: input.perPage,
          }),
        ),
        runGithub(() => octokit.rest.search.topics({ q: 'is:featured', per_page: 30 })),
      ]);
      if (trending.status === 'rejected') throw trending.reason;
      return {
        query: q,
        note: 'GitHub has no trending API; this is repositories created in the window, ranked by stars.',
        total: trending.value.data.total_count,
        items: trending.value.data.items.map(mapSearchRepo),
        featuredTopics:
          topics.status === 'fulfilled'
            ? topics.value.data.items.map((topic) => ({
                name: topic.name,
                displayName: topic.display_name,
                shortDescription: topic.short_description,
                featured: topic.featured,
                curated: topic.curated,
              }))
            : [],
      };
    }),

  /** Topics browse/search. */
  githubTopics: protectedProcedure
    .input(z.object({ query: z.string().trim().max(100).default(''), ...pageInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const q = input.query ? normaliseTopic(input.query) : 'is:featured';
      const { data } = await runGithub(() =>
        octokit.rest.search.topics({ q, page: input.page, per_page: input.perPage }),
      );
      return {
        total: data.total_count,
        items: data.items.map((topic) => ({
          name: topic.name,
          displayName: topic.display_name,
          shortDescription: topic.short_description,
          description: topic.description,
          featured: topic.featured,
          curated: topic.curated,
          createdAt: topic.created_at,
        })),
      };
    }),

  /** Marketplace: Actions/apps listings via repository search. */
  githubMarketplace: protectedProcedure
    .input(
      z.object({
        category: z.string().trim().max(50).default('actions'),
        query: z.string().trim().max(100).optional(),
        ...pageInput,
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const q = marketplaceQuery(input.category, input.query);
      const { data } = await runGithub(() =>
        octokit.rest.search.repos({
          q,
          sort: 'stars',
          order: 'desc',
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return {
        query: q,
        note: 'GitHub has no Marketplace API; listings are repositories carrying the marketplace topic, ranked by stars.',
        total: data.total_count,
        items: data.items.map(mapSearchRepo),
      };
    }),

  /**
   * Import an external git repository: create the target repository,
   * mirror-clone the source server-side, mirror-push all refs.
   * Host-access gated (server network + git execution).
   */
  githubImportRepository: hostProcedure
    .input(
      z.object({
        sourceUrl: z.string().trim().min(1).max(500),
        name: repoNameInput,
        org: loginInput.optional(),
        private: z.boolean().default(true),
        description: z.string().max(350).default(''),
        sourceUsername: z.string().trim().max(200).optional(),
        sourcePassword: z.string().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const source = parseImportSource(input.sourceUrl);
      if (!source)
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message:
            'Source must be a public https:// git URL without embedded credentials, e.g. https://gitlab.com/group/project.git',
        });
      await assertPublicHost(source.hostname);
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { token, hostname } = await githubToken(ctx.headers, ctx.session.user.id);
      const body = {
        name: input.name,
        description: input.description || undefined,
        private: input.private,
        auto_init: false,
      };
      const { data: created } = await runGithub(() =>
        input.org
          ? octokit.rest.repos.createInOrg(omitUndefined({ org: input.org, ...body }))
          : octokit.rest.repos.createForAuthenticatedUser(omitUndefined(body)),
      );
      const [owner = '', repo = ''] = created.full_name.split('/');
      const workRoot = path.join(WORKSPACE_ROOT, 'data', 'github-import', randomUUID());
      const mirror = path.join(workRoot, 'mirror.git');
      try {
        await mkdir(workRoot, { recursive: true });
        await writeFile(
          path.join(WORKSPACE_ROOT, 'data', 'github-import', '.gitignore'),
          '*\n',
        ).catch((error: unknown) => {
          ignoreCaughtError(
            'github import repository in github discovery',
            error,
            'create-only guard file may already exist',
          );
        });
        const sourceEnv =
          input.sourceUsername || input.sourcePassword
            ? await askpassEnv(
                workRoot,
                'source-askpass',
                input.sourceUsername ?? 'git',
                input.sourcePassword ?? '',
              )
            : {};
        const cloned = await git(['clone', '--mirror', source.url, mirror], { env: sourceEnv });
        if (!cloned.ok)
          throw new TRPCError({
            code: 'BAD_GATEWAY',
            message: `Import clone failed (target ${created.full_name} was created empty): ${cloned.stderr.trim().slice(-500)}`,
          });
        const counted = await git(['count-objects', '-v'], { cwd: mirror });
        const sizeKiB = Number(/size-pack:\s*(\d+)/.exec(counted.stdout)?.[1] ?? 0);
        if (sizeKiB > 2 * 1024 * 1024)
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: `Source pack is ${(sizeKiB / 1024 / 1024).toFixed(2)} GiB, over GitHub's 2 GiB push limit; target ${created.full_name} was created empty.`,
          });
        const head = await git(['symbolic-ref', '--short', 'HEAD'], { cwd: mirror });
        const destEnv = await askpassEnv(workRoot, 'dest-askpass', 'x-access-token', token);
        const pushed = await git(['push', '--mirror', githubCloneUrl(hostname, owner, repo)], {
          cwd: mirror,
          env: destEnv,
        });
        if (!pushed.ok)
          throw new TRPCError({
            code: 'BAD_GATEWAY',
            message: `Import push failed (target ${created.full_name} was created empty): ${pushed.stderr.trim().slice(-500)}`,
          });
        const defaultBranch = head.ok ? head.stdout.trim() : '';
        if (defaultBranch && defaultBranch !== created.default_branch) {
          await runGithub(() =>
            octokit.rest.repos.update({
              owner,
              repo,
              default_branch: defaultBranch,
            }),
          ).catch((error: unknown) => {
            reportCaughtError('github import repository in github discovery', error);
          });
        }
        const refs = await git(['for-each-ref', '--format=%(refname)'], { cwd: mirror });
        return {
          fullName: created.full_name,
          url: created.html_url,
          sourceUrl: source.url,
          defaultBranch: defaultBranch || created.default_branch,
          refCount: refs.stdout.split('\n').filter(Boolean).length,
          packSizeKiB: sizeKiB,
        };
      } finally {
        await rm(workRoot, { recursive: true, force: true }).catch((error: unknown) => {
          ignoreCaughtError(
            'github import repository in github discovery',
            error,
            'best-effort teardown; the primary outcome is already decided',
          );
        });
      }
    }),

  /**
   * Social-preview (OpenGraph) image, fetched server-side (PLAN
   * row 92). GraphQL `openGraphImageUrl` / `usesCustomOpenGraphImage`
   * are the canonical read state (custom upload vs generated);
   * there is no REST/GraphQL upload call, so the response carries
   * the prepared web-settings handoff (`uploadPlan`) instead of
   * pretending an upload endpoint exists. GraphQL failure leaves
   * `usesCustomImage` null (unknown), never guessed. The connected
   * host (github.com or GHES) drives both the settings handoff and
   * the image URL: an enterprise repo never falls back to the
   * github.com generated-image endpoint.
   */
  githubSocialPreview: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    // Mirror githubClient's host choice: a linked provider token is
    // github.com; the stored device-flow connection carries its host.
    let hostname = 'github.com';
    try {
      await providerAccessToken(ctx.headers, 'github');
    } catch {
      hostname = (await getStoredGitHubConnection(ctx.session.user.id))?.hostname ?? hostname;
    }
    let canonicalUrl: string | null = null;
    let usesCustomImage: boolean | null = null;
    try {
      const data = await runGithub(() =>
        octokit.graphql<{
          repository: { openGraphImageUrl: string; usesCustomOpenGraphImage: boolean } | null;
        }>(
          `query($owner: String!, $name: String!) {
            repository(owner: $owner, name: $name) {
              openGraphImageUrl
              usesCustomOpenGraphImage
            }
          }`,
          { owner: input.owner, name: input.repo },
        ),
      );
      canonicalUrl = data.repository?.openGraphImageUrl ?? null;
      usesCustomImage = data.repository?.usesCustomOpenGraphImage ?? null;
    } catch (error) {
      ignoreCaughtError(
        'github social preview in github discovery',
        error,
        'optional remote data; the fallback renders without it',
      );
      canonicalUrl = null;
      usesCustomImage = null;
    }
    const url = resolveSocialPreviewImageUrl({
      canonicalUrl,
      owner: input.owner,
      repo: input.repo,
      hostname,
    });
    let image: { contentType: string; dataBase64: string } | null = null;
    try {
      if (!url) throw new Error('No fetchable social-preview image URL for this host.');
      const response = await fetchUpstreamStream(url, {
        timeoutMs: 10_000,
        // A connected GHES host is user-configured and may live on
        // the LAN/tailnet; github.com stays public-only.
        policy: hostname === 'github.com' ? undefined : { allowPrivateNetwork: true },
      });
      const declaredLength = Number(
        response.headers.find(([name]) => name.toLowerCase() === 'content-length')?.[1],
      );
      if (response.status >= 200 && response.status < 300 && !(declaredLength > 2 * 1024 * 1024)) {
        // Bounded streaming read: content-length can lie or be absent,
        // so never buffer the whole body before checking its size.
        const bytes = await readSocialPreviewImageBytes(response.body);
        // Never trust the response MIME type: only a sniffed PNG/JPEG/GIF
        // is served back, labelled with its canonical content type.
        const format = bytes ? sniffSocialPreviewFormat(bytes) : null;
        if (bytes && format)
          image = {
            contentType: socialPreviewContentType(format),
            dataBase64: Buffer.from(bytes).toString('base64'),
          };
      } else {
        await response.body?.cancel();
      }
    } catch (error) {
      ignoreCaughtError(
        'github social preview in github discovery',
        error,
        'optional status query; the fallback reports unknown',
      );
      image = null;
    }
    const uploadPlan = socialPreviewUploadPlan(input.owner, input.repo, undefined, hostname);
    return {
      url,
      hostname,
      image,
      usesCustomImage,
      uploadSupportedViaApi: uploadPlan.uploadSupportedViaApi,
      settingsUrl: uploadPlan.settingsUrl,
      uploadPlan,
      note: uploadPlan.reason,
    };
  }),

  /** Pinned + pinnable items for a user/org profile. */
  githubPinnedItems: protectedProcedure
    .input(z.object({ login: loginInput, org: z.boolean().default(false) }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const [state, hostname] = await Promise.all([
        fetchPinnedItems(octokit, input.login, input.org),
        githubHostname(ctx.headers, ctx.session.user.id),
      ]);
      return {
        ...state,
        hostname,
        profileUrl: pinnedItemsProfileUrl(input.login, hostname),
        changeSupportedViaApi: false as const,
        note: 'GitHub GraphQL exposes pinned/pinnable items but no mutation to change pins; pinning is web-only.',
      };
    }),

  /**
   * Pin/unpin plan (PLAN row 89): validates the desired pinned set
   * against live GraphQL state and returns the exact pin/unpin diff
   * plus the prepared web handoff. No pin mutation exists, so this
   * never claims a pin changed; invalid selections fail closed in
   * the plan (`ok: false` with named errors).
   */
  githubPinnedItemsPlan: protectedProcedure
    .input(
      z.object({
        login: loginInput,
        org: z.boolean().default(false),
        desiredIds: z.array(z.string().trim().min(1).max(200)).max(20),
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const [state, hostname] = await Promise.all([
        fetchPinnedItems(octokit, input.login, input.org),
        githubHostname(ctx.headers, ctx.session.user.id),
      ]);
      const plan = planPinnedItemsChange({
        login: input.login,
        hostname,
        viewerCanChange: state.viewerCanChange,
        pinned: state.pinned,
        pinnable: state.pinnable,
        desiredIds: input.desiredIds,
      });
      return { ...state, plan };
    }),
};
