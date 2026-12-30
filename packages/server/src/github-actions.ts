import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { parseWorkflowDispatchInputs } from '@dockflow/plugin-forge/functions/github-workflow-inputs';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { bodyInput, githubClient, mapUser, ownerRepoInput, pageInput, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * GitHub Actions + Releases procedures (parity slice 3,
 * .agents/notes/requirements/github.md §7-8; contract .agents/notes/plans/github-client.md).
 * Same rules as packages/server/src/github.ts: Octokit server-side with the
 * signed-in user's token, zod-validated inputs, capped payloads.
 * Binary downloads (artifacts, release assets) return base64 with a
 * hard cap; logs return capped text.
 */

const MAX_DOWNLOAD_BYTES = 32 * 1024 * 1024;
const MAX_LOG_CHARS = 1_000_000;

const runIdInput = ownerRepoInput.extend({ runId: z.number().int().positive() });
const workflowIdInput = ownerRepoInput.extend({
  workflowId: z.union([z.number().int().positive(), z.string().trim().min(1).max(255)]),
});
const releaseIdInput = ownerRepoInput.extend({ releaseId: z.number().int().positive() });

function toBase64(data: unknown): string {
  const bytes =
    data instanceof ArrayBuffer
      ? new Uint8Array(data)
      : ArrayBuffer.isView(data)
        ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
        : typeof data === 'string'
          ? new TextEncoder().encode(data)
          : null;
  if (!bytes)
    throw new TRPCError({ code: 'BAD_GATEWAY', message: 'GitHub returned an unreadable file.' });
  if (bytes.byteLength > MAX_DOWNLOAD_BYTES)
    throw new TRPCError({
      code: 'PAYLOAD_TOO_LARGE',
      message: `File is ${Math.round(bytes.byteLength / 1024 / 1024)} MB; in-app download caps at ${MAX_DOWNLOAD_BYTES / 1024 / 1024} MB.`,
    });
  return Buffer.from(bytes).toString('base64');
}

const mapRelease = (release: {
  id: number;
  tag_name: string;
  name: string | null;
  body?: string | null | undefined;
  draft: boolean;
  prerelease: boolean;
  target_commitish: string;
  author: { login?: string; avatar_url?: string } | null;
  created_at: string;
  published_at: string | null;
  html_url: string;
  assets: Array<{
    id: number;
    name: string;
    label: string | null;
    size: number;
    download_count: number;
    content_type: string;
    browser_download_url: string;
  }>;
}) => ({
  id: release.id,
  tag: release.tag_name,
  name: release.name,
  body: release.body ?? '',
  draft: release.draft,
  prerelease: release.prerelease,
  target: release.target_commitish,
  author: mapUser(release.author),
  createdAt: release.created_at,
  publishedAt: release.published_at,
  url: release.html_url,
  assets: release.assets.map((asset) => ({
    id: asset.id,
    name: asset.name,
    label: asset.label,
    size: asset.size,
    downloads: asset.download_count,
    contentType: asset.content_type,
    downloadUrl: asset.browser_download_url,
  })),
});

export const githubActionsProcedures = {
  githubWorkflows: protectedProcedure
    .input(ownerRepoInput.extend({ ...pageInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.actions.listRepoWorkflows({
          owner: input.owner,
          repo: input.repo,
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return {
        total: data.total_count,
        items: data.workflows.map((workflow) => ({
          id: workflow.id,
          name: workflow.name,
          path: workflow.path,
          state: workflow.state,
          createdAt: workflow.created_at,
          updatedAt: workflow.updated_at,
          url: workflow.html_url,
        })),
      };
    }),

  /** workflow_dispatch form definition, parsed server-side from the YAML. */
  githubWorkflowDispatchInputs: protectedProcedure
    .input(ownerRepoInput.extend({ path: z.string().trim().min(1).max(512) }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.getContent({
          owner: input.owner,
          repo: input.repo,
          path: input.path,
        }),
      );
      if (Array.isArray(data) || data.type !== 'file' || !('content' in data))
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Workflow file not found.' });
      const yaml = Buffer.from(data.content, 'base64').toString('utf8');
      return parseWorkflowDispatchInputs(yaml);
    }),

  githubSetWorkflowState: protectedProcedure
    .input(workflowIdInput.extend({ enabled: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo, workflow_id: input.workflowId };
      await runGithub(() =>
        input.enabled
          ? octokit.rest.actions.enableWorkflow(base)
          : octokit.rest.actions.disableWorkflow(base),
      );
      return { ok: true, enabled: input.enabled };
    }),

  githubDispatchWorkflow: protectedProcedure
    .input(
      workflowIdInput.extend({
        ref: z.string().trim().min(1).max(255),
        inputs: z
          .record(z.string().max(100), z.string().max(4096))
          .refine((value) => Object.keys(value).length <= 25, 'Too many inputs')
          .default({}),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.actions.createWorkflowDispatch({
          owner: input.owner,
          repo: input.repo,
          workflow_id: input.workflowId,
          ref: input.ref,
          inputs: input.inputs,
        }),
      );
      return { ok: true };
    }),

  githubRerunWorkflowRun: protectedProcedure
    .input(runIdInput.extend({ failedOnly: z.boolean().default(false) }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo, run_id: input.runId };
      await runGithub(() =>
        input.failedOnly
          ? octokit.rest.actions.reRunWorkflowFailedJobs(base)
          : octokit.rest.actions.reRunWorkflow(base),
      );
      return { ok: true };
    }),

  githubCancelWorkflowRun: protectedProcedure.input(runIdInput).mutation(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    await runGithub(() =>
      octokit.rest.actions.cancelWorkflowRun({
        owner: input.owner,
        repo: input.repo,
        run_id: input.runId,
      }),
    );
    return { ok: true };
  }),

  githubDeleteWorkflowRun: protectedProcedure.input(runIdInput).mutation(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    await runGithub(() =>
      octokit.rest.actions.deleteWorkflowRun({
        owner: input.owner,
        repo: input.repo,
        run_id: input.runId,
      }),
    );
    return { ok: true };
  }),

  githubJobLogs: protectedProcedure
    .input(ownerRepoInput.extend({ jobId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.actions.downloadJobLogsForWorkflowRun({
          owner: input.owner,
          repo: input.repo,
          job_id: input.jobId,
        }),
      );
      const text =
        typeof data === 'string'
          ? data
          : data instanceof ArrayBuffer
            ? new TextDecoder().decode(data)
            : String(data ?? '');
      return {
        text: text.slice(0, MAX_LOG_CHARS),
        truncated: text.length > MAX_LOG_CHARS,
        totalChars: text.length,
      };
    }),

  githubJobAnnotations: protectedProcedure
    .input(ownerRepoInput.extend({ jobId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const annotations = await runGithub(() =>
        octokit.paginate(octokit.rest.checks.listAnnotations, {
          owner: input.owner,
          repo: input.repo,
          check_run_id: input.jobId,
          per_page: 100,
        }),
      );
      return annotations.map((annotation) => ({
        path: annotation.path,
        startLine: annotation.start_line,
        endLine: annotation.end_line,
        level: annotation.annotation_level,
        title: annotation.title,
        message: annotation.message,
        details: annotation.raw_details,
      }));
    }),

  githubRunArtifacts: protectedProcedure
    .input(runIdInput.extend({ ...pageInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.actions.listWorkflowRunArtifacts({
          owner: input.owner,
          repo: input.repo,
          run_id: input.runId,
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return {
        total: data.total_count,
        items: data.artifacts.map((artifact) => ({
          id: artifact.id,
          name: artifact.name,
          size: artifact.size_in_bytes,
          expired: artifact.expired,
          createdAt: artifact.created_at,
          expiresAt: artifact.expires_at,
        })),
      };
    }),

  githubDownloadArtifact: protectedProcedure
    .input(
      ownerRepoInput.extend({
        artifactId: z.number().int().positive(),
        name: z.string().trim().min(1).max(255),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.actions.downloadArtifact({
          owner: input.owner,
          repo: input.repo,
          artifact_id: input.artifactId,
          archive_format: 'zip',
        }),
      );
      return {
        filename: input.name.endsWith('.zip') ? input.name : `${input.name}.zip`,
        dataBase64: toBase64(data),
      };
    }),

  githubDeleteArtifact: protectedProcedure
    .input(ownerRepoInput.extend({ artifactId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.actions.deleteArtifact({
          owner: input.owner,
          repo: input.repo,
          artifact_id: input.artifactId,
        }),
      );
      return { ok: true };
    }),

  githubActionsCaches: protectedProcedure
    .input(ownerRepoInput.extend({ ...pageInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo };
      const [{ data: list }, usage] = await Promise.all([
        runGithub(() =>
          octokit.rest.actions.getActionsCacheList({
            ...base,
            page: input.page,
            per_page: input.perPage,
          }),
        ),
        runGithub(() => octokit.rest.actions.getActionsCacheUsage(base)).catch((error: unknown) => {
          ignoreCaughtError(
            'github actions caches in github actions',
            error,
            'optional remote data; the fallback renders without it',
          );
          return null;
        }),
      ]);
      return {
        total: list.total_count,
        usageBytes: usage?.data.active_caches_size_in_bytes ?? null,
        usageCount: usage?.data.active_caches_count ?? null,
        items: list.actions_caches.map((cache) => ({
          id: cache.id,
          key: cache.key,
          ref: cache.ref,
          size: cache.size_in_bytes,
          createdAt: cache.created_at,
          lastAccessedAt: cache.last_accessed_at,
        })),
      };
    }),

  githubDeleteActionsCache: protectedProcedure
    .input(ownerRepoInput.extend({ cacheId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.actions.deleteActionsCacheById({
          owner: input.owner,
          repo: input.repo,
          cache_id: input.cacheId,
        }),
      );
      return { ok: true };
    }),

  githubRunners: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data } = await runGithub(() =>
      octokit.rest.actions.listSelfHostedRunnersForRepo({
        owner: input.owner,
        repo: input.repo,
        per_page: 100,
      }),
    );
    return {
      total: data.total_count,
      items: data.runners.map((runner) => ({
        id: runner.id,
        name: runner.name,
        os: runner.os,
        status: runner.status,
        busy: runner.busy,
        labels: runner.labels.map((label) => label.name),
      })),
    };
  }),

  // --- Releases -------------------------------------------------------------

  githubRelease: protectedProcedure.input(releaseIdInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data } = await runGithub(() =>
      octokit.rest.repos.getRelease({
        owner: input.owner,
        repo: input.repo,
        release_id: input.releaseId,
      }),
    );
    return mapRelease(data);
  }),

  githubCreateRelease: protectedProcedure
    .input(
      ownerRepoInput.extend({
        tag: z.string().trim().min(1).max(255),
        target: z.string().trim().max(255).optional(),
        name: z.string().trim().max(255).optional(),
        body: bodyInput,
        draft: z.boolean().default(false),
        prerelease: z.boolean().default(false),
        generateNotes: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.createRelease(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            tag_name: input.tag,
            target_commitish: input.target || undefined,
            name: input.name || undefined,
            body: input.generateNotes ? undefined : input.body || undefined,
            draft: input.draft,
            prerelease: input.prerelease,
            generate_release_notes: input.generateNotes || undefined,
          }),
        ),
      );
      return mapRelease(data);
    }),

  githubUpdateRelease: protectedProcedure
    .input(
      releaseIdInput.extend({
        tag: z.string().trim().min(1).max(255).optional(),
        target: z.string().trim().max(255).optional(),
        name: z.string().trim().max(255).optional(),
        body: z.string().max(65_536).optional(),
        draft: z.boolean().optional(),
        prerelease: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.updateRelease(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            release_id: input.releaseId,
            tag_name: input.tag,
            target_commitish: input.target || undefined,
            name: input.name,
            body: input.body,
            draft: input.draft,
            prerelease: input.prerelease,
          }),
        ),
      );
      return mapRelease(data);
    }),

  githubDeleteRelease: protectedProcedure.input(releaseIdInput).mutation(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    await runGithub(() =>
      octokit.rest.repos.deleteRelease({
        owner: input.owner,
        repo: input.repo,
        release_id: input.releaseId,
      }),
    );
    return { ok: true };
  }),

  githubGenerateReleaseNotes: protectedProcedure
    .input(
      ownerRepoInput.extend({
        tag: z.string().trim().min(1).max(255),
        target: z.string().trim().max(255).optional(),
        previousTag: z.string().trim().max(255).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.generateReleaseNotes(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            tag_name: input.tag,
            target_commitish: input.target || undefined,
            previous_tag_name: input.previousTag || undefined,
          }),
        ),
      );
      return { name: data.name, body: data.body };
    }),

  githubDownloadReleaseAsset: protectedProcedure
    .input(
      ownerRepoInput.extend({
        assetId: z.number().int().positive(),
        name: z.string().trim().min(1).max(255),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.request('GET /repos/{owner}/{repo}/releases/assets/{asset_id}', {
          owner: input.owner,
          repo: input.repo,
          asset_id: input.assetId,
          headers: { accept: 'application/octet-stream' },
        }),
      );
      return { filename: input.name, dataBase64: toBase64(data) };
    }),

  githubDeleteReleaseAsset: protectedProcedure
    .input(ownerRepoInput.extend({ assetId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.repos.deleteReleaseAsset({
          owner: input.owner,
          repo: input.repo,
          asset_id: input.assetId,
        }),
      );
      return { ok: true };
    }),
};
