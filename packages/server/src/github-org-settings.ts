import { buildAuditPhrase } from '@dockflow/client/lib/build-audit-phrase';
import { normaliseOrgActionsPermissions } from '@dockflow/client/lib/normalise-org-actions-permissions';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { parseActionPatterns } from '@dockflow/client/lib/parse-action-patterns';
import { readOrgPrivileges } from '@dockflow/client/lib/read-org-privileges';
import { sanitiseOrgPrivilegePatch } from '@dockflow/client/lib/sanitise-org-privilege-patch';
import { summariseAuditEntry } from '@dockflow/client/lib/summarise-audit-entry';
import { summariseSamlState } from '@dockflow/client/lib/summarise-saml-state';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { githubClient, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * Organisation settings procedures (Repository parity slice 21,
 * .agents/notes/requirements/github.md §12): profile + member privileges
 * (GET/PATCH /orgs/{org}), organisation Actions permissions /
 * allowed-actions / workflow-token defaults, the audit log (raw
 * route — Octokit has no method), and SAML/SSO state display
 * (GraphQL samlIdentityProvider + externalIdentities; GitHub has
 * no SAML write API for user tokens, so it is read-only here).
 * Org Actions secrets/variables reuse the slice-7 scoped
 * procedures with scope 'org'. Auto-projected as MCP tools.
 */

const orgInput = z.object({
  org: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[A-Za-z0-9-]+$/, 'Invalid GitHub organisation'),
});

const profilePatchInput = z.object({
  name: z.string().trim().max(255).optional(),
  description: z.string().trim().max(500).optional(),
  company: z.string().trim().max(255).optional(),
  blog: z.string().trim().max(255).optional(),
  location: z.string().trim().max(255).optional(),
  email: z.string().trim().max(255).optional(),
  twitterUsername: z.string().trim().max(50).optional(),
});

function settled<T>(result: PromiseSettledResult<T>): { value: T | null; error: string | null } {
  return result.status === 'fulfilled'
    ? { value: result.value, error: null }
    : {
        value: null,
        error: result.reason instanceof Error ? result.reason.message : 'Request failed',
      };
}

export const githubOrgSettingsProcedures = {
  /**
   * Everything the org Settings tab shows, each section settled
   * independently: non-owners see profile + what their role allows,
   * owner-only sections report their error instead of failing all.
   */
  githubOrgSettings: protectedProcedure.input(orgInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data: org } = await runGithub(() => octokit.rest.orgs.get({ org: input.org }));
    const [membership, actions, allowed, workflow, saml] = await Promise.allSettled([
      octokit.rest.orgs.getMembershipForAuthenticatedUser({ org: input.org }),
      octokit.rest.actions.getGithubActionsPermissionsOrganization({ org: input.org }),
      octokit.rest.actions.getAllowedActionsOrganization({ org: input.org }),
      octokit.rest.actions.getGithubActionsDefaultWorkflowPermissionsOrganization({
        org: input.org,
      }),
      octokit.graphql<{
        organization: {
          samlIdentityProvider: {
            ssoUrl: string | null;
            issuer: string | null;
            digestMethod: string | null;
            signatureMethod: string | null;
          } | null;
          externalIdentities: { totalCount: number };
        };
      }>(
        `query($org: String!) {
          organization(login: $org) {
            samlIdentityProvider { ssoUrl issuer digestMethod signatureMethod }
            externalIdentities(first: 1) { totalCount }
          }
        }`,
        { org: input.org },
      ),
    ]);
    const membershipResult = settled(membership);
    const actionsResult = settled(actions);
    const allowedResult = settled(allowed);
    const workflowResult = settled(workflow);
    const samlResult = settled(saml);
    const orgRecord = org as unknown as Record<string, unknown>;
    return {
      login: org.login,
      profile: {
        name: org.name ?? '',
        description: org.description ?? '',
        company: org.company ?? '',
        blog: org.blog ?? '',
        location: org.location ?? '',
        email: org.email ?? '',
        twitterUsername: org.twitter_username ?? '',
        billingEmail: typeof orgRecord.billing_email === 'string' ? orgRecord.billing_email : null,
        plan: org.plan?.name ?? null,
        twoFactorRequired:
          typeof orgRecord.two_factor_requirement_enabled === 'boolean'
            ? orgRecord.two_factor_requirement_enabled
            : null,
      },
      privileges: readOrgPrivileges(orgRecord),
      viewerRole: membershipResult.value?.data.role ?? null,
      viewerState: membershipResult.value?.data.state ?? null,
      actions: actionsResult.value
        ? normaliseOrgActionsPermissions(actionsResult.value.data)
        : null,
      actionsError: actionsResult.error,
      allowedActions: allowedResult.value
        ? {
            githubOwnedAllowed: allowedResult.value.data.github_owned_allowed ?? false,
            verifiedAllowed: allowedResult.value.data.verified_allowed ?? false,
            patternsAllowed: allowedResult.value.data.patterns_allowed ?? [],
          }
        : null,
      workflowPermissions: workflowResult.value
        ? {
            defaultWorkflowPermissions: workflowResult.value.data.default_workflow_permissions,
            canApprovePullRequestReviews:
              workflowResult.value.data.can_approve_pull_request_reviews,
          }
        : null,
      saml: samlResult.value
        ? summariseSamlState({
            provider: samlResult.value.organization.samlIdentityProvider,
            externalIdentities: samlResult.value.organization.externalIdentities.totalCount,
          })
        : null,
      samlError: samlResult.error,
    };
  }),

  /** Update profile fields and/or member privileges in one PATCH. */
  githubUpdateOrgSettings: protectedProcedure
    .input(
      orgInput.extend({
        profile: profilePatchInput.optional(),
        privileges: z.record(z.string(), z.union([z.boolean(), z.string()])).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const privileges = sanitiseOrgPrivilegePatch(input.privileges ?? {});
      const profile = input.profile ?? {};
      const patch: Record<string, unknown> = { ...privileges };
      if (profile.name !== undefined) patch.name = profile.name;
      if (profile.description !== undefined) patch.description = profile.description;
      if (profile.company !== undefined) patch.company = profile.company;
      if (profile.blog !== undefined) patch.blog = profile.blog;
      if (profile.location !== undefined) patch.location = profile.location;
      if (profile.email !== undefined) patch.email = profile.email;
      if (profile.twitterUsername !== undefined) patch.twitter_username = profile.twitterUsername;
      if (Object.keys(patch).length === 0)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Nothing to update' });
      await runGithub(() =>
        octokit.rest.orgs.update({ org: input.org, ...patch } as Parameters<
          typeof octokit.rest.orgs.update
        >[0]),
      );
      return { updated: Object.keys(patch) };
    }),

  githubSetOrgActionsPermissions: protectedProcedure
    .input(
      orgInput.extend({
        enabledRepositories: z.enum(['all', 'none', 'selected']),
        allowedActions: z.enum(['all', 'local_only', 'selected']).optional(),
        shaPinningRequired: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.actions.setGithubActionsPermissionsOrganization(
          omitUndefined({
            org: input.org,
            enabled_repositories: input.enabledRepositories,
            allowed_actions:
              input.enabledRepositories === 'none' ? undefined : input.allowedActions,
            sha_pinning_required: input.shaPinningRequired,
          }),
        ),
      );
      return { updated: true };
    }),

  githubSetOrgAllowedActions: protectedProcedure
    .input(
      orgInput.extend({
        githubOwnedAllowed: z.boolean(),
        verifiedAllowed: z.boolean(),
        patternsText: z.string().max(20_000).default(''),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const patterns = parseActionPatterns(input.patternsText);
      await runGithub(() =>
        octokit.rest.actions.setAllowedActionsOrganization({
          org: input.org,
          github_owned_allowed: input.githubOwnedAllowed,
          verified_allowed: input.verifiedAllowed,
          patterns_allowed: patterns,
        }),
      );
      return { patterns: patterns.length };
    }),

  githubSetOrgWorkflowPermissions: protectedProcedure
    .input(
      orgInput.extend({
        defaultWorkflowPermissions: z.enum(['read', 'write']),
        canApprovePullRequestReviews: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.actions.setGithubActionsDefaultWorkflowPermissionsOrganization({
          org: input.org,
          default_workflow_permissions: input.defaultWorkflowPermissions,
          can_approve_pull_request_reviews: input.canApprovePullRequestReviews,
        }),
      );
      return { updated: true };
    }),

  /**
   * Audit log (owner-only on GitHub). Raw route: Octokit exposes no
   * audit-log method. Phrase built from structured filters.
   */
  githubOrgAuditLog: protectedProcedure
    .input(
      orgInput.extend({
        actor: z.string().trim().max(100).optional(),
        action: z.string().trim().max(100).optional(),
        repo: z.string().trim().max(200).optional(),
        text: z.string().trim().max(300).optional(),
        include: z.enum(['web', 'git', 'all']).default('all'),
        order: z.enum(['asc', 'desc']).default('desc'),
        perPage: z.number().int().min(1).max(100).default(50),
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const phrase = buildAuditPhrase(input);
      const { data } = await runGithub(() =>
        octokit.request('GET /orgs/{org}/audit-log', {
          org: input.org,
          phrase: phrase || undefined,
          include: input.include,
          order: input.order,
          per_page: input.perPage,
        }),
      );
      const entries = Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
      return { phrase, items: entries.map(summariseAuditEntry) };
    }),
};
