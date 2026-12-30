import { aggregateActionsUsage } from '@dockflow/client/lib/aggregate-actions-usage';
import { STARTER_WORKFLOWS } from '@dockflow/client/lib/github-actions';
import { isWorkflowPath } from '@dockflow/client/lib/is-workflow-path';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { summariseWorkflowYaml } from '@dockflow/client/lib/summarise-workflow-yaml';
import { validateWorkflowYaml } from '@dockflow/client/lib/validate-workflow-yaml';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { githubClient, ownerRepoInput, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * GitHub Actions completion procedures (parity slice 19,
 * .agents/notes/requirements/github.md §7): workflow file view/edit with shape
 * validation, starter-workflow catalogue, and usage/billing minutes
 * aggregated server-side from job durations (the per-run timing
 * endpoint is closing down; job started/completed timestamps plus
 * runner labels carry the same billable-minutes maths). Same rules
 * as packages/server/src/github.ts: Octokit server-side, zod inputs, caps.
 */

const workflowPathInput = z
  .string()
  .trim()
  .max(255)
  .refine(isWorkflowPath, 'Path must be .github/workflows/<name>.yml');
const refInput = z.string().trim().min(1).max(255);
const shaInput = z
  .string()
  .trim()
  .regex(/^[0-9a-f]{7,64}$/i, 'Invalid blob sha');

export const githubActionsExtraProcedures = {
  /** Workflow YAML at a ref, with name/triggers/jobs summary. */
  githubWorkflowFile: protectedProcedure
    .input(ownerRepoInput.extend({ path: workflowPathInput, ref: refInput.optional() }))
    .query(async ({ ctx, input }) => {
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
      if (Array.isArray(data) || data.type !== 'file' || !('content' in data))
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Workflow file not found.' });
      const yaml = Buffer.from(data.content, 'base64').toString('utf8');
      return {
        path: input.path,
        sha: data.sha,
        size: data.size,
        yaml,
        summary: summariseWorkflowYaml(yaml),
        problems: validateWorkflowYaml(yaml),
      };
    }),

  /**
   * Create or update a workflow file with a commit. Shape-validated
   * server-side first, so a broken workflow never lands silently.
   */
  githubSaveWorkflowFile: protectedProcedure
    .input(
      ownerRepoInput.extend({
        path: workflowPathInput,
        yaml: z.string().min(1).max(256_000),
        message: z.string().trim().min(1).max(500),
        branch: refInput.optional(),
        sha: shaInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const problems = validateWorkflowYaml(input.yaml);
      if (problems.length)
        throw new TRPCError({ code: 'BAD_REQUEST', message: problems.join(' ') });
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.createOrUpdateFileContents(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            path: input.path,
            message: input.message,
            content: Buffer.from(input.yaml, 'utf8').toString('base64'),
            branch: input.branch,
            sha: input.sha,
          }),
        ),
      );
      return {
        path: input.path,
        commitSha: data.commit.sha ?? null,
        blobSha: data.content?.sha ?? null,
        summary: summariseWorkflowYaml(input.yaml),
      };
    }),

  /** Starter catalogue, marking filenames the repo already has. */
  githubStarterWorkflows: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const existing = await runGithub(() =>
      octokit.rest.repos.getContent({
        owner: input.owner,
        repo: input.repo,
        path: '.github/workflows',
      }),
    )
      .then(({ data }) =>
        Array.isArray(data) ? data.map((entry) => entry.name.toLowerCase()) : [],
      )
      .catch((error: unknown) => {
        ignoreCaughtError(
          'existing in github actions extra',
          error,
          'optional remote data; the fallback renders without it',
        );
        return [] as string[];
      });
    return {
      items: STARTER_WORKFLOWS.map((starter) => ({
        ...starter,
        path: `.github/workflows/${starter.filename}`,
        exists: existing.includes(starter.filename.toLowerCase()),
      })),
    };
  }),

  /**
   * Usage/billing minutes for the most recent completed runs:
   * job durations rounded up per job with OS multipliers (private
   * repos on GitHub-hosted runners; public/self-hosted are free and
   * the readout says so). Capped fan-out, sections degrade.
   */
  githubActionsUsage: protectedProcedure
    .input(ownerRepoInput.extend({ runs: z.number().int().min(1).max(50).default(30) }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const [repo, runs] = await Promise.all([
        runGithub(() => octokit.rest.repos.get({ owner: input.owner, repo: input.repo })).then(
          ({ data }) => ({ private: data.private }),
        ),
        runGithub(() =>
          octokit.rest.actions.listWorkflowRunsForRepo({
            owner: input.owner,
            repo: input.repo,
            status: 'completed',
            per_page: input.runs,
          }),
        ).then(({ data }) => data.workflow_runs),
      ]);
      const jobLists = await Promise.all(
        runs.map((run) =>
          runGithub(() =>
            octokit.rest.actions.listJobsForWorkflowRun({
              owner: input.owner,
              repo: input.repo,
              run_id: run.id,
              per_page: 100,
            }),
          )
            .then(({ data }) =>
              data.jobs.map((job) => ({
                startedAt: job.started_at,
                completedAt: job.completed_at,
                labels: job.labels ?? [],
                conclusion: job.conclusion,
              })),
            )
            .catch((error: unknown) => {
              ignoreCaughtError(
                'github actions usage in github actions extra',
                error,
                'optional remote data; the fallback renders without it',
              );
              return [];
            }),
        ),
      );
      const usage = aggregateActionsUsage(jobLists.flat());
      const conclusions = new Map<string, number>();
      for (const run of runs)
        conclusions.set(
          run.conclusion ?? 'unknown',
          (conclusions.get(run.conclusion ?? 'unknown') ?? 0) + 1,
        );
      return {
        private: repo.private,
        runs: runs.length,
        windowFrom: runs.at(-1)?.created_at ?? null,
        windowTo: runs[0]?.created_at ?? null,
        conclusions: [...conclusions.entries()]
          .map(([conclusion, count]) => ({ conclusion, count }))
          .sort((a, b) => b.count - a.count),
        ...usage,
      };
    }),
};
