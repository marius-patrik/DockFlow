import { z } from 'zod';
import { omitUndefined } from '../../lib/omit-undefined';
import { protectedProcedure } from '../procedure';
import { githubClient } from './github-client';
import { orgTeamInput, ownerInput, ownerRepoInput } from './github-inputs';
import { mapUser, settledValue } from './github-mappers';
import { runGithub } from './run-github';

export const githubOrgProcedures = {
  githubOrgs: protectedProcedure.input(z.object({}).optional()).query(async ({ ctx }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const [orgsResult, membershipsResult] = await Promise.allSettled([
      runGithub(() =>
        octokit.paginate(octokit.rest.orgs.listForAuthenticatedUser, { per_page: 100 }),
      ),
      octokit.paginate(octokit.rest.orgs.listMembershipsForAuthenticatedUser, {
        state: 'active',
        per_page: 100,
      }),
    ]);
    if (orgsResult.status === 'rejected') throw orgsResult.reason;
    const roleByLogin = new Map(
      settledValue(membershipsResult, []).map((membership) => [
        membership.organization.login,
        membership.role as string,
      ]),
    );
    return {
      items: orgsResult.value.slice(0, 500).map((org) => ({
        login: org.login,
        avatarUrl: org.avatar_url,
        description: org.description,
        role: roleByLogin.get(org.login) ?? null,
      })),
    };
  }),

  /**
   * Org detail. Members/teams/repos/outside collaborators/invitations are
   * permission-gated to different degrees, so each is best-effort: a
   * rejected part comes back empty instead of failing the whole view.
   */
  githubOrg: protectedProcedure
    .input(z.object({ org: ownerInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: org } = await runGithub(() => octokit.rest.orgs.get({ org: input.org }));
      const [members, teams, repos, outside, invitations] = await Promise.allSettled([
        octokit.paginate(octokit.rest.orgs.listMembers, { org: input.org, per_page: 100 }),
        octokit.paginate(octokit.rest.teams.list, { org: input.org, per_page: 100 }),
        octokit.paginate(octokit.rest.repos.listForOrg, {
          org: input.org,
          type: 'all',
          sort: 'updated',
          per_page: 100,
        }),
        octokit.paginate(octokit.rest.orgs.listOutsideCollaborators, {
          org: input.org,
          per_page: 100,
        }),
        octokit.paginate(octokit.rest.orgs.listPendingInvitations, {
          org: input.org,
          per_page: 100,
        }),
      ]);
      return {
        login: org.login,
        name: org.name ?? null,
        avatarUrl: org.avatar_url,
        description: org.description,
        blog: org.blog ?? null,
        location: org.location ?? null,
        publicRepos: org.public_repos,
        privateRepos: org.total_private_repos ?? null,
        followers: org.followers ?? 0,
        following: org.following ?? 0,
        createdAt: org.created_at,
        url: org.html_url,
        members: settledValue(members, [])
          .slice(0, 500)
          .map((member) => ({
            login: member.login,
            avatarUrl: member.avatar_url,
            role: null as string | null,
          })),
        teams: settledValue(teams, [])
          .slice(0, 500)
          .map((team) => ({
            id: team.id,
            slug: team.slug,
            name: team.name,
            description: team.description,
            privacy: team.privacy ?? null,
            parentSlug: team.parent?.slug ?? null,
            membersCount: (team as { members_count?: number }).members_count ?? null,
            reposCount: (team as { repos_count?: number }).repos_count ?? null,
          })),
        repos: settledValue(repos, [])
          .slice(0, 500)
          .map((repo) => ({
            name: repo.name,
            fullName: repo.full_name,
            private: repo.private,
            description: repo.description,
            language: repo.language,
            stars: repo.stargazers_count,
            updatedAt: repo.updated_at,
          })),
        outsideCollaborators: settledValue(outside, []).slice(0, 500).map(mapUser).filter(Boolean),
        invitations: settledValue(invitations, [])
          .slice(0, 500)
          .map((invitation) => ({
            id: invitation.id,
            login: invitation.login,
            email: invitation.email,
            role: invitation.role,
            createdAt: invitation.created_at,
          })),
      };
    }),

  githubCreateTeam: protectedProcedure
    .input(
      z.object({
        org: ownerInput,
        name: z.string().trim().min(1).max(100),
        description: z.string().max(4096).optional(),
        privacy: z.enum(['closed', 'secret']).default('closed'),
        parentTeamId: z.number().int().positive().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.teams.create(
          omitUndefined({
            org: input.org,
            name: input.name,
            description: input.description,
            privacy: input.privacy,
            parent_team_id: input.parentTeamId,
          }),
        ),
      );
      return { id: data.id, slug: data.slug, name: data.name };
    }),

  githubUpdateTeam: protectedProcedure
    .input(
      orgTeamInput.extend({
        name: z.string().trim().min(1).max(100).optional(),
        description: z.string().max(4096).optional(),
        privacy: z.enum(['closed', 'secret']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.teams.updateInOrg(
          omitUndefined({
            org: input.org,
            team_slug: input.teamSlug,
            name: input.name,
            description: input.description,
            privacy: input.privacy,
          }),
        ),
      );
      return { id: data.id, slug: data.slug, name: data.name };
    }),

  githubDeleteTeam: protectedProcedure.input(orgTeamInput).mutation(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    await runGithub(() =>
      octokit.rest.teams.deleteInOrg({ org: input.org, team_slug: input.teamSlug }),
    );
    return { ok: true };
  }),

  /** Members with their team role (one membership lookup each, cap 100). */
  githubTeamMembers: protectedProcedure.input(orgTeamInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const members = await runGithub(() =>
      octokit.paginate(octokit.rest.teams.listMembersInOrg, {
        org: input.org,
        team_slug: input.teamSlug,
        per_page: 100,
      }),
    );
    const capped = members.slice(0, 100);
    const roles = await Promise.allSettled(
      capped.map((member) =>
        octokit.rest.teams.getMembershipForUserInOrg({
          org: input.org,
          team_slug: input.teamSlug,
          username: member.login,
        }),
      ),
    );
    return {
      items: capped.map((member, index) => ({
        login: member.login,
        avatarUrl: member.avatar_url,
        role:
          roles[index]?.status === 'fulfilled' ? (roles[index].value.data.role as string) : null,
      })),
    };
  }),

  githubAddTeamMember: protectedProcedure
    .input(
      orgTeamInput.extend({
        username: ownerInput,
        role: z.enum(['member', 'maintainer']).default('member'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.teams.addOrUpdateMembershipForUserInOrg({
          org: input.org,
          team_slug: input.teamSlug,
          username: input.username,
          role: input.role,
        }),
      );
      return { state: data.state, role: data.role };
    }),

  githubRemoveTeamMember: protectedProcedure
    .input(orgTeamInput.extend({ username: ownerInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.teams.removeMembershipForUserInOrg({
          org: input.org,
          team_slug: input.teamSlug,
          username: input.username,
        }),
      );
      return { ok: true };
    }),

  githubTeamRepos: protectedProcedure.input(orgTeamInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const repos = await runGithub(() =>
      octokit.paginate(octokit.rest.teams.listReposInOrg, {
        org: input.org,
        team_slug: input.teamSlug,
        per_page: 100,
      }),
    );
    return {
      items: repos.slice(0, 500).map((repo) => ({
        fullName: repo.full_name,
        private: repo.private,
        permissions: {
          admin: repo.permissions?.admin ?? false,
          push: repo.permissions?.push ?? false,
          pull: repo.permissions?.pull ?? false,
        },
      })),
    };
  }),

  githubSetTeamRepo: protectedProcedure
    .input(
      orgTeamInput.extend({
        owner: ownerInput,
        repo: ownerRepoInput.shape.repo,
        permission: z.enum(['pull', 'triage', 'push', 'maintain', 'admin']),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.teams.addOrUpdateRepoPermissionsInOrg({
          org: input.org,
          team_slug: input.teamSlug,
          owner: input.owner,
          repo: input.repo,
          permission: input.permission,
        }),
      );
      return { ok: true };
    }),

  githubRemoveTeamRepo: protectedProcedure
    .input(orgTeamInput.extend({ owner: ownerInput, repo: ownerRepoInput.shape.repo }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.teams.removeRepoInOrg({
          org: input.org,
          team_slug: input.teamSlug,
          owner: input.owner,
          repo: input.repo,
        }),
      );
      return { ok: true };
    }),

  githubOrgMemberRole: protectedProcedure
    .input(
      z.object({
        org: ownerInput,
        username: ownerInput,
        role: z.enum(['admin', 'member']),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.orgs.setMembershipForUser({
          org: input.org,
          username: input.username,
          role: input.role,
        }),
      );
      return { state: data.state, role: data.role };
    }),

  githubRemoveOrgMember: protectedProcedure
    .input(z.object({ org: ownerInput, username: ownerInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.orgs.removeMember({ org: input.org, username: input.username }),
      );
      return { ok: true };
    }),

  // --- Discussions (GraphQL; no REST surface) --------------------------------
};
