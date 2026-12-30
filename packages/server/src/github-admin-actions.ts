import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { githubClient, mapUser, ownerRepoInput, runGithub } from './github';
import { protectedProcedure } from './procedure';
import { sealGitHubSecret } from './seal-git-hub-secret';

/**
 * GitHub Actions admin (parity slice 7, .agents/notes/requirements/github.md §7):
 * Actions/workflow permissions, secrets (sealed-box encrypted
 * server-side; values never returned) and variables at repo/org/
 * environment scope, environments with protection rules, and pending
 * deployment approvals. Auto-MCP via the integrations router spread.
 */

const secretNameInput = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'Secret/variable names use letters, digits and underscores');
const environmentNameInput = z.string().trim().min(1).max(255);

/** Secrets/variables live at repo, org (owner is the org) or environment scope. */
const scopedInput = ownerRepoInput.extend({
  scope: z.enum(['repo', 'org', 'environment']).default('repo'),
  environment: environmentNameInput.optional(),
});

function requireEnvironment(input: { scope: string; environment?: string }): string {
  if (input.scope === 'environment' && !input.environment)
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Environment name is required' });
  return input.environment ?? '';
}

export const githubAdminActionsProcedures = {
  /** Actions permissions: which actions may run + workflow token defaults. */
  githubActionsPermissions: protectedProcedure
    .input(ownerRepoInput)
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const [permissions, workflow] = await Promise.all([
        runGithub(() => octokit.rest.actions.getGithubActionsPermissionsRepository(input)),
        runGithub(() =>
          octokit.rest.actions.getGithubActionsDefaultWorkflowPermissionsRepository(input),
        ),
      ]);
      return {
        enabled: permissions.data.enabled,
        allowedActions: permissions.data.allowed_actions ?? null,
        shaPinningRequired: permissions.data.sha_pinning_required ?? false,
        defaultWorkflowPermissions: workflow.data.default_workflow_permissions,
        canApprovePullRequestReviews: workflow.data.can_approve_pull_request_reviews,
      };
    }),

  githubSetActionsPermissions: protectedProcedure
    .input(
      ownerRepoInput.extend({
        enabled: z.boolean(),
        allowedActions: z.enum(['all', 'local_only', 'selected']).optional(),
        shaPinningRequired: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.actions.setGithubActionsPermissionsRepository(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            enabled: input.enabled,
            allowed_actions: input.enabled ? input.allowedActions : undefined,
            sha_pinning_required: input.shaPinningRequired,
          }),
        ),
      );
      return { updated: true };
    }),

  githubSetWorkflowPermissions: protectedProcedure
    .input(
      ownerRepoInput.extend({
        defaultWorkflowPermissions: z.enum(['read', 'write']),
        canApprovePullRequestReviews: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.actions.setGithubActionsDefaultWorkflowPermissionsRepository({
          owner: input.owner,
          repo: input.repo,
          default_workflow_permissions: input.defaultWorkflowPermissions,
          can_approve_pull_request_reviews: input.canApprovePullRequestReviews,
        }),
      );
      return { updated: true };
    }),

  /** Actions secrets at repo/org/environment scope. Names + dates only. */
  githubActionsSecrets: protectedProcedure.input(scopedInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const environment = requireEnvironment(omitUndefined(input));
    const data = await runGithub(() =>
      input.scope === 'org'
        ? octokit.paginate(octokit.rest.actions.listOrgSecrets, {
            org: input.owner,
            per_page: 100,
          })
        : input.scope === 'environment'
          ? octokit.paginate(octokit.rest.actions.listEnvironmentSecrets, {
              owner: input.owner,
              repo: input.repo,
              environment_name: environment,
              per_page: 100,
            })
          : octokit.paginate(octokit.rest.actions.listRepoSecrets, { ...input, per_page: 100 }),
    );
    return {
      items: data.slice(0, 500).map((secret) => ({
        name: secret.name,
        createdAt: secret.created_at,
        updatedAt: secret.updated_at,
        visibility:
          'visibility' in secret && typeof secret.visibility === 'string'
            ? secret.visibility
            : null,
      })),
    };
  }),

  githubSetActionsSecret: protectedProcedure
    .input(
      scopedInput.extend({
        name: secretNameInput,
        value: z.string().min(1).max(65_536),
        visibility: z.enum(['all', 'private', 'selected']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const environment = requireEnvironment(omitUndefined(input));
      const { data: publicKey } = await runGithub(() =>
        input.scope === 'org'
          ? octokit.rest.actions.getOrgPublicKey({ org: input.owner })
          : input.scope === 'environment'
            ? octokit.rest.actions.getEnvironmentPublicKey({
                owner: input.owner,
                repo: input.repo,
                environment_name: environment,
              })
            : octokit.rest.actions.getRepoPublicKey({ owner: input.owner, repo: input.repo }),
      );
      const encryptedValue = await sealGitHubSecret(publicKey.key, input.value);
      await runGithub(() =>
        input.scope === 'org'
          ? octokit.rest.actions.createOrUpdateOrgSecret({
              org: input.owner,
              secret_name: input.name,
              encrypted_value: encryptedValue,
              key_id: publicKey.key_id,
              visibility: input.visibility ?? 'private',
            })
          : input.scope === 'environment'
            ? octokit.rest.actions.createOrUpdateEnvironmentSecret({
                owner: input.owner,
                repo: input.repo,
                environment_name: environment,
                secret_name: input.name,
                encrypted_value: encryptedValue,
                key_id: publicKey.key_id,
              })
            : octokit.rest.actions.createOrUpdateRepoSecret({
                owner: input.owner,
                repo: input.repo,
                secret_name: input.name,
                encrypted_value: encryptedValue,
                key_id: publicKey.key_id,
              }),
      );
      return { name: input.name, scope: input.scope };
    }),

  githubDeleteActionsSecret: protectedProcedure
    .input(scopedInput.extend({ name: secretNameInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const environment = requireEnvironment(omitUndefined(input));
      await runGithub(() =>
        input.scope === 'org'
          ? octokit.rest.actions.deleteOrgSecret({ org: input.owner, secret_name: input.name })
          : input.scope === 'environment'
            ? octokit.rest.actions.deleteEnvironmentSecret({
                owner: input.owner,
                repo: input.repo,
                environment_name: environment,
                secret_name: input.name,
              })
            : octokit.rest.actions.deleteRepoSecret({
                owner: input.owner,
                repo: input.repo,
                secret_name: input.name,
              }),
      );
      return { deleted: true };
    }),

  /** Actions variables at repo/org/environment scope (values readable). */
  githubActionsVariables: protectedProcedure.input(scopedInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const environment = requireEnvironment(omitUndefined(input));
    const data = await runGithub(() =>
      input.scope === 'org'
        ? octokit.paginate(octokit.rest.actions.listOrgVariables, {
            org: input.owner,
            per_page: 100,
          })
        : input.scope === 'environment'
          ? octokit.paginate(octokit.rest.actions.listEnvironmentVariables, {
              owner: input.owner,
              repo: input.repo,
              environment_name: environment,
              per_page: 100,
            })
          : octokit.paginate(octokit.rest.actions.listRepoVariables, {
              owner: input.owner,
              repo: input.repo,
              per_page: 100,
            }),
    );
    return {
      items: data.slice(0, 500).map((variable) => ({
        name: variable.name,
        value: variable.value,
        createdAt: variable.created_at,
        updatedAt: variable.updated_at,
        visibility:
          'visibility' in variable && typeof variable.visibility === 'string'
            ? variable.visibility
            : null,
      })),
    };
  }),

  githubSetActionsVariable: protectedProcedure
    .input(
      scopedInput.extend({
        name: secretNameInput,
        value: z.string().max(65_536),
        visibility: z.enum(['all', 'private', 'selected']).optional(),
        create: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const environment = requireEnvironment(omitUndefined(input));
      await runGithub<unknown>(() => {
        if (input.scope === 'org')
          return input.create
            ? octokit.rest.actions.createOrgVariable({
                org: input.owner,
                name: input.name,
                value: input.value,
                visibility: input.visibility ?? 'private',
              })
            : octokit.rest.actions.updateOrgVariable(
                omitUndefined({
                  org: input.owner,
                  name: input.name,
                  value: input.value,
                  visibility: input.visibility,
                }),
              );
        if (input.scope === 'environment')
          return input.create
            ? octokit.rest.actions.createEnvironmentVariable({
                owner: input.owner,
                repo: input.repo,
                environment_name: environment,
                name: input.name,
                value: input.value,
              })
            : octokit.rest.actions.updateEnvironmentVariable({
                owner: input.owner,
                repo: input.repo,
                environment_name: environment,
                name: input.name,
                value: input.value,
              });
        return input.create
          ? octokit.rest.actions.createRepoVariable({
              owner: input.owner,
              repo: input.repo,
              name: input.name,
              value: input.value,
            })
          : octokit.rest.actions.updateRepoVariable({
              owner: input.owner,
              repo: input.repo,
              name: input.name,
              value: input.value,
            });
      });
      return { name: input.name, scope: input.scope };
    }),

  githubDeleteActionsVariable: protectedProcedure
    .input(scopedInput.extend({ name: secretNameInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const environment = requireEnvironment(omitUndefined(input));
      await runGithub(() =>
        input.scope === 'org'
          ? octokit.rest.actions.deleteOrgVariable({ org: input.owner, name: input.name })
          : input.scope === 'environment'
            ? octokit.rest.actions.deleteEnvironmentVariable({
                owner: input.owner,
                repo: input.repo,
                environment_name: environment,
                name: input.name,
              })
            : octokit.rest.actions.deleteRepoVariable({
                owner: input.owner,
                repo: input.repo,
                name: input.name,
              }),
      );
      return { deleted: true };
    }),

  /** Environments with protection rules (wait timer, reviewers, branch policy). */
  githubEnvironments: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data } = await runGithub(() =>
      octokit.rest.repos.getAllEnvironments({ ...input, per_page: 100 }),
    );
    return {
      items: (data.environments ?? []).map((environment) => ({
        id: environment.id,
        name: environment.name,
        createdAt: environment.created_at,
        updatedAt: environment.updated_at,
        protectionRules: (environment.protection_rules ?? []).map((rule) => ({
          id: rule.id,
          type: rule.type,
          waitTimer: 'wait_timer' in rule ? rule.wait_timer : null,
          reviewers:
            'reviewers' in rule
              ? (rule.reviewers ?? []).map((reviewer) => ({
                  type: reviewer.type,
                  id: reviewer.reviewer?.id ?? null,
                  login:
                    reviewer.reviewer && 'login' in reviewer.reviewer
                      ? reviewer.reviewer.login
                      : null,
                  slug:
                    reviewer.reviewer && 'slug' in reviewer.reviewer
                      ? reviewer.reviewer.slug
                      : null,
                }))
              : [],
        })),
        deploymentBranchPolicy: environment.deployment_branch_policy
          ? {
              protectedBranches: environment.deployment_branch_policy.protected_branches,
              customBranchPolicies: environment.deployment_branch_policy.custom_branch_policies,
            }
          : null,
      })),
    };
  }),

  githubUpsertEnvironment: protectedProcedure
    .input(
      ownerRepoInput.extend({
        name: environmentNameInput,
        waitTimer: z.number().int().min(0).max(43_200).optional(),
        reviewerUserIds: z.array(z.number().int().positive()).max(6).optional(),
        reviewerTeamIds: z.array(z.number().int().positive()).max(6).optional(),
        preventSelfReview: z.boolean().optional(),
        protectedBranches: z.boolean().optional(),
        customBranchPolicies: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const reviewers = [
        ...(input.reviewerUserIds ?? []).map((id) => ({ type: 'User' as const, id })),
        ...(input.reviewerTeamIds ?? []).map((id) => ({ type: 'Team' as const, id })),
      ];
      const { data } = await runGithub(() =>
        octokit.rest.repos.createOrUpdateEnvironment(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            environment_name: input.name,
            wait_timer: input.waitTimer,
            reviewers: reviewers.length ? reviewers : undefined,
            prevent_self_review: input.preventSelfReview,
            deployment_branch_policy:
              input.protectedBranches === undefined && input.customBranchPolicies === undefined
                ? undefined
                : {
                    protected_branches: input.protectedBranches ?? false,
                    custom_branch_policies: input.customBranchPolicies ?? false,
                  },
          }),
        ),
      );
      return { id: data.id, name: data.name };
    }),

  githubDeleteEnvironment: protectedProcedure
    .input(ownerRepoInput.extend({ name: environmentNameInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.repos.deleteAnEnvironment({
          owner: input.owner,
          repo: input.repo,
          environment_name: input.name,
        }),
      );
      return { deleted: true };
    }),

  /** Pending deployment approvals for a workflow run. */
  githubPendingDeployments: protectedProcedure
    .input(ownerRepoInput.extend({ runId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.actions.getPendingDeploymentsForRun({
          owner: input.owner,
          repo: input.repo,
          run_id: input.runId,
        }),
      );
      return {
        items: data.map((pending) => ({
          environmentId: pending.environment.id,
          environmentName: pending.environment.name,
          waitTimer: pending.wait_timer,
          waitTimerStartedAt: pending.wait_timer_started_at,
          currentUserCanApprove: pending.current_user_can_approve,
          reviewers: pending.reviewers.map((reviewer) => ({
            type: reviewer.type,
            user:
              reviewer.reviewer && 'login' in reviewer.reviewer
                ? mapUser(reviewer.reviewer as { login: string; avatar_url: string })
                : null,
          })),
        })),
      };
    }),

  githubReviewPendingDeployments: protectedProcedure
    .input(
      ownerRepoInput.extend({
        runId: z.number().int().positive(),
        environmentIds: z.array(z.number().int().positive()).min(1).max(50),
        state: z.enum(['approved', 'rejected']),
        comment: z.string().max(1000).default(''),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.actions.reviewPendingDeploymentsForRun({
          owner: input.owner,
          repo: input.repo,
          run_id: input.runId,
          environment_ids: input.environmentIds,
          state: input.state,
          comment: input.comment,
        }),
      );
      return { reviewed: true };
    }),
};
