import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { githubClient, mapUser, ownerRepoInput, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * GitHub repository settings / admin (parity slice 7,
 * .agents/notes/requirements/github.md §16 + §7 secrets/variables/environments;
 * contract .agents/notes/plans/github-client.md). General settings, collaborators
 * and invitations, rulesets, webhooks, deploy keys, Actions permissions,
 * secrets (sealed-box encrypted server-side; values never returned),
 * variables, environments with protection rules, Pages, interaction
 * limits and the danger zone (transfer/archive/delete with typed
 * confirmation). Octokit server-side with the signed-in user's token;
 * auto-MCP via the integrations router spread in packages/server/src/trpc.ts.
 */

const loginInput = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9-]+$/, 'Invalid GitHub login');
const permissionInput = z.enum(['pull', 'triage', 'push', 'maintain', 'admin']);

export const githubAdminProcedures = {
  /** General repository settings + the viewer's permission on the repo. */
  githubRepoSettings: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data: repo } = await runGithub(() => octokit.rest.repos.get(input));
    return {
      name: repo.name,
      fullName: repo.full_name,
      description: repo.description,
      homepage: repo.homepage,
      private: repo.private,
      archived: repo.archived,
      isTemplate: repo.is_template ?? false,
      defaultBranch: repo.default_branch,
      hasIssues: repo.has_issues,
      hasProjects: repo.has_projects,
      hasWiki: repo.has_wiki,
      hasDiscussions: repo.has_discussions ?? false,
      hasDownloads: repo.has_downloads,
      allowSquashMerge: repo.allow_squash_merge ?? true,
      allowMergeCommit: repo.allow_merge_commit ?? true,
      allowRebaseMerge: repo.allow_rebase_merge ?? true,
      allowAutoMerge: repo.allow_auto_merge ?? false,
      deleteBranchOnMerge: repo.delete_branch_on_merge ?? false,
      allowForking: repo.allow_forking ?? true,
      webCommitSignoffRequired: repo.web_commit_signoff_required ?? false,
      squashMergeCommitTitle: repo.squash_merge_commit_title ?? null,
      squashMergeCommitMessage: repo.squash_merge_commit_message ?? null,
      mergeCommitTitle: repo.merge_commit_title ?? null,
      mergeCommitMessage: repo.merge_commit_message ?? null,
      permissions: repo.permissions ?? null,
    };
  }),

  githubUpdateRepoSettings: protectedProcedure
    .input(
      ownerRepoInput.extend({
        name: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .regex(/^[A-Za-z0-9_.-]+$/)
          .optional(),
        description: z.string().max(350).nullable().optional(),
        homepage: z.string().max(500).nullable().optional(),
        private: z.boolean().optional(),
        archived: z.boolean().optional(),
        isTemplate: z.boolean().optional(),
        defaultBranch: z.string().trim().min(1).max(255).optional(),
        hasIssues: z.boolean().optional(),
        hasProjects: z.boolean().optional(),
        hasWiki: z.boolean().optional(),
        hasDiscussions: z.boolean().optional(),
        hasDownloads: z.boolean().optional(),
        allowSquashMerge: z.boolean().optional(),
        allowMergeCommit: z.boolean().optional(),
        allowRebaseMerge: z.boolean().optional(),
        allowAutoMerge: z.boolean().optional(),
        deleteBranchOnMerge: z.boolean().optional(),
        allowForking: z.boolean().optional(),
        webCommitSignoffRequired: z.boolean().optional(),
        squashMergeCommitTitle: z.enum(['PR_TITLE', 'COMMIT_OR_PR_TITLE']).optional(),
        squashMergeCommitMessage: z.enum(['PR_BODY', 'COMMIT_MESSAGES', 'BLANK']).optional(),
        mergeCommitTitle: z.enum(['PR_TITLE', 'MERGE_MESSAGE']).optional(),
        mergeCommitMessage: z.enum(['PR_BODY', 'PR_TITLE', 'BLANK']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { owner, repo, ...fields } = input;
      const { data } = await runGithub(() =>
        octokit.rest.repos.update(
          omitUndefined({
            owner,
            repo,
            name: fields.name,
            description: fields.description ?? undefined,
            homepage: fields.homepage ?? undefined,
            private: fields.private,
            archived: fields.archived,
            is_template: fields.isTemplate,
            default_branch: fields.defaultBranch,
            has_issues: fields.hasIssues,
            has_projects: fields.hasProjects,
            has_wiki: fields.hasWiki,
            has_discussions: fields.hasDiscussions,
            has_downloads: fields.hasDownloads,
            allow_squash_merge: fields.allowSquashMerge,
            allow_merge_commit: fields.allowMergeCommit,
            allow_rebase_merge: fields.allowRebaseMerge,
            allow_auto_merge: fields.allowAutoMerge,
            delete_branch_on_merge: fields.deleteBranchOnMerge,
            allow_forking: fields.allowForking,
            web_commit_signoff_required: fields.webCommitSignoffRequired,
            squash_merge_commit_title: fields.squashMergeCommitTitle,
            squash_merge_commit_message: fields.squashMergeCommitMessage,
            merge_commit_title: fields.mergeCommitTitle,
            merge_commit_message: fields.mergeCommitMessage,
          }),
        ),
      );
      return { fullName: data.full_name, archived: data.archived, private: data.private };
    }),

  /** Collaborators (with permission) + pending invitations + teams. */
  githubCollaborators: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const [collaborators, invitations, teams] = await Promise.all([
      runGithub(() =>
        octokit.paginate(octokit.rest.repos.listCollaborators, { ...input, per_page: 100 }),
      ),
      runGithub(() =>
        octokit.paginate(octokit.rest.repos.listInvitations, { ...input, per_page: 100 }),
      ).catch((error: unknown) => {
        ignoreCaughtError(
          'github collaborators in github admin',
          error,
          'optional remote data; the fallback renders without it',
        );
        return [];
      }),
      runGithub(() =>
        octokit.paginate(octokit.rest.repos.listTeams, { ...input, per_page: 100 }),
      ).catch((error: unknown) => {
        ignoreCaughtError(
          'github collaborators in github admin',
          error,
          'optional remote data; the fallback renders without it',
        );
        return [];
      }),
    ]);
    return {
      collaborators: collaborators.slice(0, 500).map((user) => ({
        user: mapUser(user),
        permission: user.role_name ?? null,
        permissions: user.permissions ?? null,
      })),
      invitations: invitations.slice(0, 200).map((invitation) => ({
        id: invitation.id,
        invitee: mapUser(invitation.invitee),
        inviter: mapUser(invitation.inviter),
        permission: invitation.permissions,
        createdAt: invitation.created_at,
        expired: invitation.expired,
      })),
      teams: teams.slice(0, 200).map((team) => ({
        id: team.id,
        name: team.name,
        slug: team.slug,
        permission: team.permission,
        privacy: team.privacy,
      })),
    };
  }),

  githubAddCollaborator: protectedProcedure
    .input(ownerRepoInput.extend({ username: loginInput, permission: permissionInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { status } = await runGithub(() => octokit.rest.repos.addCollaborator(input));
      // 201 = invitation created, 204 = already a collaborator (permission updated).
      return { invited: status === 201 };
    }),

  githubRemoveCollaborator: protectedProcedure
    .input(ownerRepoInput.extend({ username: loginInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() => octokit.rest.repos.removeCollaborator(input));
      return { removed: true };
    }),

  githubUpdateInvitation: protectedProcedure
    .input(
      ownerRepoInput.extend({
        invitationId: z.number().int().positive(),
        permission: permissionInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.repos.updateInvitation({
          owner: input.owner,
          repo: input.repo,
          invitation_id: input.invitationId,
          permissions:
            input.permission === 'pull'
              ? 'read'
              : input.permission === 'push'
                ? 'write'
                : input.permission,
        }),
      );
      return { updated: true };
    }),

  githubDeleteInvitation: protectedProcedure
    .input(ownerRepoInput.extend({ invitationId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.repos.deleteInvitation({
          owner: input.owner,
          repo: input.repo,
          invitation_id: input.invitationId,
        }),
      );
      return { deleted: true };
    }),

  /** Repository rulesets (branch/tag protection as data). */
  githubRulesets: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data } = await runGithub(() =>
      octokit.rest.repos.getRepoRulesets({ ...input, per_page: 100 }),
    );
    return {
      items: data.map((ruleset) => ({
        id: ruleset.id,
        name: ruleset.name,
        target: ruleset.target,
        enforcement: ruleset.enforcement,
        sourceType: ruleset.source_type,
      })),
    };
  }),

  githubRuleset: protectedProcedure
    .input(ownerRepoInput.extend({ rulesetId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.getRepoRuleset({
          owner: input.owner,
          repo: input.repo,
          ruleset_id: input.rulesetId,
        }),
      );
      return {
        id: data.id,
        name: data.name,
        target: data.target,
        enforcement: data.enforcement,
        conditions: data.conditions ?? null,
        rules: (data.rules ?? []).map((rule) => ({ type: rule.type })),
        bypassActors: (data.bypass_actors ?? []).map((actor) => ({
          actorId: actor.actor_id ?? null,
          actorType: actor.actor_type,
          bypassMode: actor.bypass_mode,
        })),
      };
    }),

  githubCreateRuleset: protectedProcedure
    .input(
      ownerRepoInput.extend({
        name: z.string().trim().min(1).max(255),
        target: z.enum(['branch', 'tag']).default('branch'),
        enforcement: z.enum(['disabled', 'active', 'evaluate']).default('active'),
        include: z.array(z.string().trim().min(1).max(255)).max(50).default(['~DEFAULT_BRANCH']),
        exclude: z.array(z.string().trim().min(1).max(255)).max(50).default([]),
        rules: z
          .array(
            z.enum([
              'deletion',
              'non_fast_forward',
              'required_linear_history',
              'required_signatures',
              'pull_request',
              'required_status_checks',
              'creation',
              'update',
            ]),
          )
          .min(1)
          .max(20),
        requiredApprovingReviewCount: z.number().int().min(0).max(10).default(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.createRepoRuleset({
          owner: input.owner,
          repo: input.repo,
          name: input.name,
          target: input.target,
          enforcement: input.enforcement,
          conditions: { ref_name: { include: input.include, exclude: input.exclude } },
          rules: input.rules.map((type) =>
            type === 'pull_request'
              ? {
                  type,
                  parameters: {
                    required_approving_review_count: input.requiredApprovingReviewCount,
                    dismiss_stale_reviews_on_push: false,
                    require_code_owner_review: false,
                    require_last_push_approval: false,
                    required_review_thread_resolution: false,
                  },
                }
              : type === 'required_status_checks'
                ? {
                    type,
                    parameters: {
                      required_status_checks: [],
                      strict_required_status_checks_policy: false,
                    },
                  }
                : { type },
          ) as never,
        }),
      );
      return { id: data.id, name: data.name };
    }),

  githubUpdateRulesetEnforcement: protectedProcedure
    .input(
      ownerRepoInput.extend({
        rulesetId: z.number().int().positive(),
        enforcement: z.enum(['disabled', 'active', 'evaluate']),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: current } = await runGithub(() =>
        octokit.rest.repos.getRepoRuleset({
          owner: input.owner,
          repo: input.repo,
          ruleset_id: input.rulesetId,
        }),
      );
      const { data } = await runGithub(() =>
        octokit.rest.repos.updateRepoRuleset(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            ruleset_id: input.rulesetId,
            name: current.name,
            target: current.target === 'repository' ? undefined : current.target,
            enforcement: input.enforcement,
            bypass_actors: current.bypass_actors as never,
            conditions: current.conditions as never,
            rules: current.rules as never,
          }),
        ),
      );
      return { id: data.id, enforcement: data.enforcement };
    }),

  githubDeleteRuleset: protectedProcedure
    .input(ownerRepoInput.extend({ rulesetId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.repos.deleteRepoRuleset({
          owner: input.owner,
          repo: input.repo,
          ruleset_id: input.rulesetId,
        }),
      );
      return { deleted: true };
    }),

  /** Webhooks + deliveries. Secret values are write-only, never returned. */
  githubWebhooks: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const data = await runGithub(() =>
      octokit.paginate(octokit.rest.repos.listWebhooks, { ...input, per_page: 100 }),
    );
    return {
      items: data.slice(0, 200).map((hook) => ({
        id: hook.id,
        name: hook.name,
        active: hook.active,
        events: hook.events,
        url: hook.config?.url ?? null,
        contentType: hook.config?.content_type ?? null,
        insecureSsl: hook.config?.insecure_ssl === '1',
        createdAt: hook.created_at,
        updatedAt: hook.updated_at,
        lastResponse: hook.last_response
          ? { code: hook.last_response.code, status: hook.last_response.status }
          : null,
      })),
    };
  }),

  githubCreateWebhook: protectedProcedure
    .input(
      ownerRepoInput.extend({
        url: z.string().trim().url().max(2000),
        contentType: z.enum(['json', 'form']).default('json'),
        secret: z.string().max(1000).optional(),
        insecureSsl: z.boolean().default(false),
        events: z.array(z.string().trim().min(1).max(100)).min(1).max(50).default(['push']),
        active: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.createWebhook({
          owner: input.owner,
          repo: input.repo,
          name: 'web',
          active: input.active,
          events: input.events,
          config: omitUndefined({
            url: input.url,
            content_type: input.contentType,
            secret: input.secret || undefined,
            insecure_ssl: input.insecureSsl ? '1' : '0',
          }),
        }),
      );
      return { id: data.id };
    }),

  githubUpdateWebhook: protectedProcedure
    .input(
      ownerRepoInput.extend({
        hookId: z.number().int().positive(),
        url: z.string().trim().url().max(2000).optional(),
        contentType: z.enum(['json', 'form']).optional(),
        secret: z.string().max(1000).optional(),
        insecureSsl: z.boolean().optional(),
        events: z.array(z.string().trim().min(1).max(100)).min(1).max(50).optional(),
        active: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.updateWebhook(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            hook_id: input.hookId,
            active: input.active,
            events: input.events,
            config: omitUndefined({
              url: input.url,
              content_type: input.contentType,
              secret: input.secret || undefined,
              insecure_ssl:
                input.insecureSsl === undefined ? undefined : input.insecureSsl ? '1' : '0',
            }),
          }),
        ),
      );
      return { id: data.id, active: data.active };
    }),

  githubDeleteWebhook: protectedProcedure
    .input(ownerRepoInput.extend({ hookId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.repos.deleteWebhook({
          owner: input.owner,
          repo: input.repo,
          hook_id: input.hookId,
        }),
      );
      return { deleted: true };
    }),

  githubPingWebhook: protectedProcedure
    .input(ownerRepoInput.extend({ hookId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.repos.pingWebhook({
          owner: input.owner,
          repo: input.repo,
          hook_id: input.hookId,
        }),
      );
      return { pinged: true };
    }),

  githubWebhookDeliveries: protectedProcedure
    .input(ownerRepoInput.extend({ hookId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.listWebhookDeliveries({
          owner: input.owner,
          repo: input.repo,
          hook_id: input.hookId,
          per_page: 30,
        }),
      );
      return {
        items: data.map((delivery) => ({
          id: delivery.id,
          guid: delivery.guid,
          event: delivery.event,
          action: delivery.action,
          status: delivery.status,
          statusCode: delivery.status_code,
          deliveredAt: delivery.delivered_at,
          redelivery: delivery.redelivery,
          duration: delivery.duration,
        })),
      };
    }),

  githubRedeliverWebhook: protectedProcedure
    .input(
      ownerRepoInput.extend({
        hookId: z.number().int().positive(),
        deliveryId: z.number().int().positive(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.repos.redeliverWebhookDelivery({
          owner: input.owner,
          repo: input.repo,
          hook_id: input.hookId,
          delivery_id: input.deliveryId,
        }),
      );
      return { redelivered: true };
    }),

  /** Deploy keys. */
  githubDeployKeys: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const data = await runGithub(() =>
      octokit.paginate(octokit.rest.repos.listDeployKeys, { ...input, per_page: 100 }),
    );
    return {
      items: data.slice(0, 200).map((key) => ({
        id: key.id,
        title: key.title,
        key: key.key,
        readOnly: key.read_only,
        verified: key.verified,
        createdAt: key.created_at,
        lastUsed: key.last_used,
      })),
    };
  }),

  githubCreateDeployKey: protectedProcedure
    .input(
      ownerRepoInput.extend({
        title: z.string().trim().min(1).max(255),
        key: z.string().trim().min(20).max(10_000),
        readOnly: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.createDeployKey({
          owner: input.owner,
          repo: input.repo,
          title: input.title,
          key: input.key,
          read_only: input.readOnly,
        }),
      );
      return { id: data.id, title: data.title };
    }),

  githubDeleteDeployKey: protectedProcedure
    .input(ownerRepoInput.extend({ keyId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.repos.deleteDeployKey({
          owner: input.owner,
          repo: input.repo,
          key_id: input.keyId,
        }),
      );
      return { deleted: true };
    }),

  /** GitHub Pages settings + latest build. Null site when Pages is off. */
  githubPages: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    try {
      const { data } = await octokit.rest.repos.getPages(input);
      return {
        site: {
          url: data.html_url,
          status: data.status,
          cname: data.cname,
          custom404: data.custom_404,
          httpsEnforced: data.https_enforced,
          buildType: data.build_type ?? null,
          sourceBranch: data.source?.branch ?? null,
          sourcePath: data.source?.path ?? null,
          public: data.public,
        },
      };
    } catch (error) {
      if ((error as { status?: number })?.status === 404) return { site: null };
      throw error;
    }
  }),

  githubUpsertPages: protectedProcedure
    .input(
      ownerRepoInput.extend({
        buildType: z.enum(['legacy', 'workflow']).optional(),
        sourceBranch: z.string().trim().min(1).max(255).optional(),
        sourcePath: z.enum(['/', '/docs']).optional(),
        cname: z.string().trim().max(255).nullable().optional(),
        httpsEnforced: z.boolean().optional(),
        create: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const source = input.sourceBranch
        ? { branch: input.sourceBranch, path: input.sourcePath ?? '/' }
        : undefined;
      if (input.create) {
        const { data } = await runGithub(() =>
          octokit.rest.repos.createPagesSite(
            omitUndefined({
              owner: input.owner,
              repo: input.repo,
              build_type: input.buildType,
              source,
            }),
          ),
        );
        return { url: data.html_url, status: data.status };
      }
      await runGithub(() =>
        octokit.rest.repos.updateInformationAboutPagesSite(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            build_type: input.buildType,
            source,
            cname: input.cname ?? undefined,
            https_enforced: input.httpsEnforced,
          }),
        ),
      );
      return { url: null, status: 'updated' };
    }),

  githubDeletePages: protectedProcedure.input(ownerRepoInput).mutation(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    await runGithub(() => octokit.rest.repos.deletePagesSite(input));
    return { deleted: true };
  }),

  githubRequestPagesBuild: protectedProcedure
    .input(ownerRepoInput)
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() => octokit.rest.repos.requestPagesBuild(input));
      return { status: data.status };
    }),

  /** Temporary interaction limits (moderation). */
  githubInteractionLimits: protectedProcedure
    .input(ownerRepoInput)
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.interactions.getRestrictionsForRepo(input),
      );
      return {
        limit: data.limit ?? null,
        origin: data.origin ?? null,
        expiresAt: data.expires_at ?? null,
      };
    }),

  githubSetInteractionLimits: protectedProcedure
    .input(
      ownerRepoInput.extend({
        limit: z.enum(['existing_users', 'contributors_only', 'collaborators_only', 'no_limit']),
        expiry: z.enum(['one_day', 'three_days', 'one_week', 'one_month', 'six_months']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      if (input.limit === 'no_limit') {
        await runGithub(() =>
          octokit.rest.interactions.removeRestrictionsForRepo({
            owner: input.owner,
            repo: input.repo,
          }),
        );
        return { limit: null };
      }
      const limit = input.limit;
      const { data } = await runGithub(() =>
        octokit.rest.interactions.setRestrictionsForRepo(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            limit,
            expiry: input.expiry,
          }),
        ),
      );
      return { limit: data.limit, expiresAt: data.expires_at ?? null };
    }),

  /** Danger zone: transfer ownership (optionally renaming). */
  githubTransferRepo: protectedProcedure
    .input(
      ownerRepoInput.extend({
        newOwner: loginInput,
        newName: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .regex(/^[A-Za-z0-9_.-]+$/)
          .optional(),
        teamIds: z.array(z.number().int().positive()).max(50).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.transfer(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            new_owner: input.newOwner,
            new_name: input.newName,
            team_ids: input.teamIds,
          }),
        ),
      );
      return { fullName: data.full_name };
    }),

  /** Danger zone: delete, gated by typing the exact repository name. */
  githubDeleteRepo: protectedProcedure
    .input(ownerRepoInput.extend({ confirmName: z.string().trim().min(1).max(200) }))
    .mutation(async ({ ctx, input }) => {
      if (input.confirmName !== input.repo)
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Type the exact repository name to confirm deletion',
        });
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() => octokit.rest.repos.delete({ owner: input.owner, repo: input.repo }));
      return { deleted: true };
    }),
};
