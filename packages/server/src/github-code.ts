import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { languageShares } from '@dockflow/plugin-forge/functions/github-code';
import { parseTopics } from '@dockflow/plugin-forge/functions/github-repo-home';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { githubClient, mapUser, ownerRepoInput, pageInput, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * GitHub code browsing + repository home (parity slice 8,
 * .agents/notes/requirements/github.md §3; contract .agents/notes/plans/github-client.md).
 * Languages/contributors/latest-commit/community sidebar data, blame
 * (GraphQL), code search, in-app file create/edit/delete/rename/upload,
 * and ZIP/tarball archive download. Octokit server-side with the
 * signed-in user's token; auto-MCP via the integrations router spread
 * in packages/server/src/trpc.ts.
 */

const MAX_ARCHIVE_BYTES = 32 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

const pathInput = z
  .string()
  .trim()
  .min(1)
  .max(1024)
  .refine((value) => !value.startsWith('/') && !value.split('/').includes('..'), 'Invalid path');
const refInput = z.string().trim().min(1).max(255);
const messageInput = z.string().trim().min(1).max(500);
const shaInput = z
  .string()
  .trim()
  .regex(/^[0-9a-f]{40}$/i, 'Invalid blob sha');

const fileInput = ownerRepoInput.extend({ path: pathInput, ref: refInput.optional() });

function archiveBase64(data: unknown): string {
  const bytes =
    data instanceof ArrayBuffer
      ? new Uint8Array(data)
      : ArrayBuffer.isView(data)
        ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
        : null;
  if (!bytes)
    throw new TRPCError({ code: 'BAD_GATEWAY', message: 'GitHub returned an unreadable archive.' });
  if (bytes.byteLength > MAX_ARCHIVE_BYTES)
    throw new TRPCError({
      code: 'PAYLOAD_TOO_LARGE',
      message: `Archive is ${Math.round(bytes.byteLength / 1024 / 1024)} MB; in-app download caps at ${MAX_ARCHIVE_BYTES / 1024 / 1024} MB. Clone the repository instead.`,
    });
  return Buffer.from(bytes).toString('base64');
}

interface BlameGraphql {
  repository: {
    object: {
      blame: {
        ranges: Array<{
          startingLine: number;
          endingLine: number;
          commit: {
            oid: string;
            messageHeadline: string;
            committedDate: string;
            author: { name: string | null; user: { login: string; avatarUrl: string } | null };
          };
        }>;
      } | null;
    } | null;
  } | null;
}

export const githubCodeProcedures = {
  /**
   * Repository-home sidebar data in one round trip: language shares,
   * top contributors, latest commit on the ref, community-standards
   * checklist, environments/deployments and the latest release.
   * Individual sections degrade to empty/null when unavailable
   * (empty repo, no releases, community profile off).
   */
  githubRepoHome: protectedProcedure
    .input(ownerRepoInput.extend({ ref: refInput.optional() }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo };
      const [languages, contributors, commits, community, deployments, release, environments] =
        await Promise.allSettled([
          octokit.rest.repos.listLanguages(base),
          octokit.rest.repos.listContributors({ ...base, per_page: 30 }),
          octokit.rest.repos.listCommits(omitUndefined({ ...base, sha: input.ref, per_page: 1 })),
          octokit.rest.repos.getCommunityProfileMetrics(base),
          octokit.rest.repos.listDeployments({ ...base, per_page: 10 }),
          octokit.rest.repos.getLatestRelease(base),
          octokit.rest.repos.getAllEnvironments({ ...base, per_page: 30 }),
        ]);
      const value = <T>(result: PromiseSettledResult<{ data: T }>): T | null =>
        result.status === 'fulfilled' ? result.value.data : null;
      const languageData = value(languages) ?? {};
      const contributorData = value(contributors) ?? [];
      const latestCommit = value(commits)?.[0] ?? null;
      const communityData = value(community);
      const deploymentData = value(deployments) ?? [];
      const releaseData = value(release);
      const environmentData = value(environments)?.environments ?? [];
      return {
        languages: languageShares(languageData as Record<string, number>),
        contributors: contributorData.slice(0, 30).map((contributor) => ({
          user: mapUser(contributor),
          contributions: contributor.contributions,
        })),
        latestCommit: latestCommit
          ? {
              sha: latestCommit.sha,
              message: latestCommit.commit.message.split('\n')[0] ?? '',
              author: mapUser(latestCommit.author),
              authorName: latestCommit.commit.author?.name ?? null,
              date: latestCommit.commit.author?.date ?? null,
              verified: latestCommit.commit.verification?.verified ?? false,
            }
          : null,
        community: communityData
          ? {
              healthPercentage: communityData.health_percentage,
              description: Boolean(communityData.description),
              documentation: Boolean(communityData.documentation),
              files: {
                codeOfConduct: Boolean(communityData.files.code_of_conduct),
                contributing: Boolean(communityData.files.contributing),
                issueTemplate: Boolean(communityData.files.issue_template),
                pullRequestTemplate: Boolean(communityData.files.pull_request_template),
                license: Boolean(communityData.files.license),
                readme: Boolean(communityData.files.readme),
              },
            }
          : null,
        deployments: deploymentData.map((deployment) => ({
          id: deployment.id,
          environment: deployment.environment,
          ref: deployment.ref,
          sha: deployment.sha,
          description: deployment.description,
          createdAt: deployment.created_at,
          creator: mapUser(deployment.creator),
        })),
        environments: environmentData.map((environment) => ({
          id: environment.id,
          name: environment.name,
          url: environment.html_url,
          protectionRules: (environment.protection_rules ?? []).map((rule) => rule.type),
          createdAt: environment.created_at,
          updatedAt: environment.updated_at,
        })),
        latestRelease: releaseData
          ? {
              tagName: releaseData.tag_name,
              name: releaseData.name,
              publishedAt: releaseData.published_at,
              prerelease: releaseData.prerelease,
            }
          : null,
      };
    }),

  /** Blame ranges for a file at a ref (GraphQL; commit per range). */
  githubFileBlame: protectedProcedure.input(fileInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const expression = `${input.ref ?? 'HEAD'}:${input.path}`;
    const data = await runGithub(() =>
      octokit.graphql<BlameGraphql>(
        `query ($owner: String!, $repo: String!, $expression: String!) {
          repository(owner: $owner, name: $repo) {
            object(expression: $expression) {
              ... on Blob {
                blame {
                  ranges {
                    startingLine
                    endingLine
                    commit {
                      oid
                      messageHeadline
                      committedDate
                      author { name user { login avatarUrl } }
                    }
                  }
                }
              }
            }
          }
        }`,
        { owner: input.owner, repo: input.repo, expression },
      ),
    );
    const ranges = data.repository?.object?.blame?.ranges ?? [];
    return {
      ranges: ranges.slice(0, 2000).map((range) => ({
        startingLine: range.startingLine,
        endingLine: range.endingLine,
        sha: range.commit.oid,
        message: range.commit.messageHeadline,
        date: range.commit.committedDate,
        author: range.commit.author.user
          ? { login: range.commit.author.user.login, avatarUrl: range.commit.author.user.avatarUrl }
          : null,
        authorName: range.commit.author.name,
      })),
    };
  }),

  /**
   * Code search (GitHub search API). With owner/repo it searches that
   * repository; without, it searches all of GitHub the token can see.
   * Text-match fragments come back for result context.
   */
  githubCodeSearch: protectedProcedure
    .input(
      z.object({
        query: z.string().trim().min(1).max(256),
        owner: z
          .string()
          .trim()
          .regex(/^[A-Za-z0-9-]+$/)
          .optional(),
        repo: z
          .string()
          .trim()
          .regex(/^[A-Za-z0-9_.-]+$/)
          .optional(),
        ...pageInput,
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const qualifier = input.owner && input.repo ? ` repo:${input.owner}/${input.repo}` : '';
      const { data } = await runGithub(() =>
        octokit.rest.search.code({
          q: `${input.query}${qualifier}`,
          page: input.page,
          per_page: input.perPage,
          mediaType: { format: 'text-match' },
        }),
      );
      return {
        total: data.total_count,
        incomplete: data.incomplete_results,
        items: data.items.map((item) => ({
          name: item.name,
          path: item.path,
          sha: item.sha,
          repoFullName: item.repository.full_name,
          fragments: (
            (item as { text_matches?: Array<{ fragment?: string | undefined }> }).text_matches ?? []
          )
            .map((match) => match.fragment ?? '')
            .filter(Boolean)
            .slice(0, 3),
        })),
      };
    }),

  /** Create or update a text file with a commit (edit-in-app). */
  githubWriteFile: protectedProcedure
    .input(
      ownerRepoInput.extend({
        path: pathInput,
        content: z.string().max(524_288),
        message: messageInput,
        branch: refInput.optional(),
        sha: shaInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.createOrUpdateFileContents(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            path: input.path,
            message: input.message,
            content: Buffer.from(input.content, 'utf8').toString('base64'),
            branch: input.branch,
            sha: input.sha,
          }),
        ),
      );
      return {
        commitSha: data.commit.sha ?? null,
        blobSha: data.content?.sha ?? null,
        path: input.path,
      };
    }),

  /** Upload a binary file (drag-drop) with a commit. Base64, capped. */
  githubUploadFile: protectedProcedure
    .input(
      ownerRepoInput.extend({
        path: pathInput,
        contentBase64: z
          .string()
          .min(1)
          .max(Math.ceil(MAX_UPLOAD_BYTES * 1.4)),
        message: messageInput,
        branch: refInput.optional(),
        sha: shaInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const bytes = Buffer.from(input.contentBase64, 'base64');
      if (bytes.byteLength > MAX_UPLOAD_BYTES)
        throw new TRPCError({
          code: 'PAYLOAD_TOO_LARGE',
          message: `Upload caps at ${MAX_UPLOAD_BYTES / 1024 / 1024} MB per file.`,
        });
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.createOrUpdateFileContents(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            path: input.path,
            message: input.message,
            content: bytes.toString('base64'),
            branch: input.branch,
            sha: input.sha,
          }),
        ),
      );
      return { commitSha: data.commit.sha ?? null, path: input.path, size: bytes.byteLength };
    }),

  /** Delete a file with a commit. */
  githubDeleteFile: protectedProcedure
    .input(
      ownerRepoInput.extend({
        path: pathInput,
        message: messageInput,
        branch: refInput.optional(),
        sha: shaInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.deleteFile(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            path: input.path,
            message: input.message,
            branch: input.branch,
            sha: input.sha,
          }),
        ),
      );
      return { commitSha: data.commit.sha ?? null, path: input.path };
    }),

  /**
   * Rename/move a file: read the blob, write it at the new path, then
   * delete the old path — two commits, content preserved byte-for-byte.
   */
  githubRenameFile: protectedProcedure
    .input(
      ownerRepoInput.extend({
        path: pathInput,
        newPath: pathInput,
        message: messageInput,
        branch: refInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.path === input.newPath)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'New path is the same as the old.' });
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: current } = await runGithub(() =>
        octokit.rest.repos.getContent(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            path: input.path,
            ref: input.branch,
          }),
        ),
      );
      if (Array.isArray(current) || !('content' in current) || typeof current.content !== 'string')
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Path is not a readable file.' });
      const created = await runGithub(() =>
        octokit.rest.repos.createOrUpdateFileContents(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            path: input.newPath,
            message: input.message,
            content: current.content.replace(/\n/g, ''),
            branch: input.branch,
          }),
        ),
      );
      await runGithub(() =>
        octokit.rest.repos.deleteFile(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            path: input.path,
            message: input.message,
            branch: input.branch,
            sha: current.sha,
          }),
        ),
      );
      return {
        commitSha: created.data.commit.sha ?? null,
        path: input.newPath,
        previousPath: input.path,
      };
    }),

  /**
   * Edit the About sidebar: description, homepage and topics in one
   * save (repos.update + replaceAllTopics). Empty strings clear the
   * description/homepage; topics are normalised server-side.
   */
  githubUpdateRepoAbout: protectedProcedure
    .input(
      ownerRepoInput.extend({
        description: z.string().trim().max(350),
        homepage: z.string().trim().max(255),
        topics: z.array(z.string().trim().max(50)).max(20),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const topics = parseTopics(input.topics.join(' '));
      const { data } = await runGithub(() =>
        octokit.rest.repos.update({
          owner: input.owner,
          repo: input.repo,
          description: input.description,
          homepage: input.homepage,
        }),
      );
      await runGithub(() =>
        octokit.rest.repos.replaceAllTopics({
          owner: input.owner,
          repo: input.repo,
          names: topics,
        }),
      );
      return {
        description: data.description,
        homepage: data.homepage,
        topics,
      };
    }),

  /**
   * Raw bytes for binary previews (STL) as base64, capped. Text
   * previews ride githubRepoContents; this exists because binary STL
   * has no text form.
   */
  githubFilePreviewBytes: protectedProcedure.input(fileInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data } = await runGithub(() =>
      octokit.rest.repos.getContent(
        omitUndefined({
          owner: input.owner,
          repo: input.repo,
          path: input.path,
          ref: input.ref,
        }),
      ),
    );
    if (Array.isArray(data) || !('content' in data) || typeof data.content !== 'string')
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Path is not a readable file.' });
    const bytes = Buffer.from(data.content, 'base64');
    if (bytes.byteLength > MAX_UPLOAD_BYTES)
      throw new TRPCError({
        code: 'PAYLOAD_TOO_LARGE',
        message: `Preview caps at ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`,
      });
    return { contentBase64: bytes.toString('base64'), size: bytes.byteLength };
  }),

  /** Download a ZIP/tarball archive of a ref (base64, capped). */
  githubRepoArchive: protectedProcedure
    .input(
      ownerRepoInput.extend({
        ref: refInput.optional(),
        format: z.enum(['zip', 'tar']).default('zip'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const params = { owner: input.owner, repo: input.repo, ref: input.ref ?? '' };
      const { data } = await runGithub(() =>
        input.format === 'zip'
          ? octokit.rest.repos.downloadZipballArchive(params)
          : octokit.rest.repos.downloadTarballArchive(params),
      );
      const refLabel = (input.ref ?? 'HEAD').replaceAll('/', '-');
      return {
        filename: `${input.repo}-${refLabel}.${input.format === 'zip' ? 'zip' : 'tar.gz'}`,
        contentBase64: archiveBase64(data),
      };
    }),
};
