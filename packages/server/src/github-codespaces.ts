import { validateCodespaceDisplayName } from '@dockflow/client/lib/validate-codespace-display-name';
import { validateCodespaceSecretName } from '@dockflow/client/lib/validate-codespace-secret-name';
import { validateCopilotUsernames } from '@dockflow/client/lib/validate-copilot-usernames';
import { validateCreateCodespace } from '@dockflow/client/lib/validate-create-codespace';
import { validateIdleTimeout } from '@dockflow/client/lib/validate-idle-timeout';
import { z } from 'zod';
import { githubClient, runGithub } from './github';
import { protectedProcedure } from './procedure';
import { sealGitHubSecret } from './seal-git-hub-secret';

/**
 * GitHub Codespaces + Copilot settings (Repository slice 26,
 * .agents/notes/requirements/github.md §16; contract
 * .agents/notes/plans/github-codespaces-copilot.md). Codespaces list/create/
 * start/stop/delete/update, machine types, user development-environment
 * secrets (sealed-box encrypted server-side), and organisation Copilot
 * billing/seats. Personal Copilot policy settings have no user-token API
 * and are stated in the UI, not faked. Auto-MCP via the integrations
 * router spread in packages/server/src/trpc.ts.
 */

const ownerRepo = z.object({
  owner: z.string().trim().min(1).max(39),
  repo: z.string().trim().min(1).max(100),
});
const codespaceName = z.object({ name: z.string().trim().min(1).max(200) });
const orgInput = z.object({ org: z.string().trim().min(1).max(39) });

type CodespaceData = {
  name: string;
  display_name?: string | null;
  state: string;
  web_url: string;
  repository: { full_name: string };
  git_status?: { ref?: string; has_unpushed_changes?: boolean; has_uncommitted_changes?: boolean };
  machine?: {
    name: string;
    display_name: string;
    cpus: number;
    memory_in_bytes: number;
    storage_in_bytes: number;
  } | null;
  idle_timeout_minutes?: number;
  retention_expires_at?: string | null;
  last_used_at?: string;
  created_at: string;
  billable_owner?: { login: string } | null;
  devcontainer_path?: string | null;
};

function mapCodespace(space: CodespaceData) {
  return {
    name: space.name,
    displayName: space.display_name ?? space.name,
    state: space.state,
    webUrl: space.web_url,
    repository: space.repository.full_name,
    branch: space.git_status?.ref ?? null,
    hasUnpushedChanges: Boolean(space.git_status?.has_unpushed_changes),
    hasUncommittedChanges: Boolean(space.git_status?.has_uncommitted_changes),
    machine: space.machine
      ? {
          name: space.machine.name,
          displayName: space.machine.display_name,
          cpus: space.machine.cpus,
          memoryGb: Math.round(space.machine.memory_in_bytes / 1_073_741_824),
          storageGb: Math.round(space.machine.storage_in_bytes / 1_073_741_824),
        }
      : null,
    idleTimeoutMinutes: space.idle_timeout_minutes ?? null,
    retentionExpiresAt: space.retention_expires_at ?? null,
    lastUsedAt: space.last_used_at ?? null,
    createdAt: space.created_at,
    billableOwner: space.billable_owner?.login ?? null,
    devcontainerPath: space.devcontainer_path ?? null,
  };
}

export const githubCodespacesProcedures = {
  githubCodespaces: protectedProcedure.query(async ({ ctx }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data } = await runGithub(() =>
      octokit.rest.codespaces.listForAuthenticatedUser({ per_page: 100 }),
    );
    return data.codespaces.map((space) => mapCodespace(space as CodespaceData));
  }),

  githubCodespaceMachines: protectedProcedure.input(ownerRepo).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data } = await runGithub(() =>
      octokit.rest.codespaces.repoMachinesForAuthenticatedUser(input),
    );
    return data.machines.map((machine) => ({
      name: machine.name,
      displayName: machine.display_name,
      cpus: machine.cpus,
      memoryGb: Math.round(machine.memory_in_bytes / 1_073_741_824),
      storageGb: Math.round(machine.storage_in_bytes / 1_073_741_824),
      prebuildAvailability: machine.prebuild_availability ?? null,
    }));
  }),

  githubCreateCodespace: protectedProcedure
    .input(
      ownerRepo.extend({
        branch: z.string().trim().max(255).optional(),
        machine: z.string().trim().max(100).optional(),
        displayName: z.string().trim().max(48).optional(),
        idleTimeoutMinutes: z.number().int().optional(),
        retentionPeriodMinutes: z.number().int().optional(),
        devcontainerPath: z.string().trim().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const errors = validateCreateCodespace(input);
      if (errors.length) throw new Error(errors.join(' '));
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.codespaces.createWithRepoForAuthenticatedUser({
          owner: input.owner,
          repo: input.repo,
          ...(input.branch ? { ref: input.branch } : {}),
          ...(input.machine ? { machine: input.machine } : {}),
          ...(input.displayName ? { display_name: input.displayName } : {}),
          ...(input.idleTimeoutMinutes !== undefined
            ? { idle_timeout_minutes: input.idleTimeoutMinutes }
            : {}),
          ...(input.retentionPeriodMinutes !== undefined
            ? { retention_period_minutes: input.retentionPeriodMinutes }
            : {}),
          ...(input.devcontainerPath ? { devcontainer_path: input.devcontainerPath } : {}),
        }),
      );
      return mapCodespace(data as CodespaceData);
    }),

  githubCodespaceAction: protectedProcedure
    .input(codespaceName.extend({ action: z.enum(['start', 'stop', 'delete']) }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      if (input.action === 'delete') {
        await runGithub(() =>
          octokit.rest.codespaces.deleteForAuthenticatedUser({ codespace_name: input.name }),
        );
        return { name: input.name, state: 'Deleted' };
      }
      const { data } = await runGithub(() =>
        input.action === 'start'
          ? octokit.rest.codespaces.startForAuthenticatedUser({ codespace_name: input.name })
          : octokit.rest.codespaces.stopForAuthenticatedUser({ codespace_name: input.name }),
      );
      return mapCodespace(data as CodespaceData);
    }),

  githubUpdateCodespace: protectedProcedure
    .input(
      codespaceName.extend({
        displayName: z.string().trim().max(48).optional(),
        idleTimeoutMinutes: z.number().int().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const error =
        validateCodespaceDisplayName(input.displayName) ??
        validateIdleTimeout(input.idleTimeoutMinutes);
      if (error) throw new Error(error);
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.codespaces.updateForAuthenticatedUser({
          codespace_name: input.name,
          ...(input.displayName ? { display_name: input.displayName } : {}),
          ...(input.idleTimeoutMinutes !== undefined
            ? { idle_timeout_minutes: input.idleTimeoutMinutes }
            : {}),
        }),
      );
      return mapCodespace(data as CodespaceData);
    }),

  githubCodespaceSecrets: protectedProcedure.query(async ({ ctx }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data } = await runGithub(() =>
      octokit.rest.codespaces.listSecretsForAuthenticatedUser({ per_page: 100 }),
    );
    return data.secrets.map((secret) => ({
      name: secret.name,
      visibility: secret.visibility,
      selectedRepositoriesUrl: secret.selected_repositories_url ?? null,
      createdAt: secret.created_at,
      updatedAt: secret.updated_at,
    }));
  }),

  githubSetCodespaceSecret: protectedProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(255),
        value: z.string().min(1).max(65_536),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const error = validateCodespaceSecretName(input.name);
      if (error) throw new Error(error);
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: publicKey } = await runGithub(() =>
        octokit.rest.codespaces.getPublicKeyForAuthenticatedUser(),
      );
      const encrypted = await sealGitHubSecret(publicKey.key, input.value);
      await runGithub(() =>
        octokit.rest.codespaces.createOrUpdateSecretForAuthenticatedUser({
          secret_name: input.name.trim(),
          encrypted_value: encrypted,
          key_id: publicKey.key_id,
        }),
      );
      return { name: input.name.trim() };
    }),

  githubDeleteCodespaceSecret: protectedProcedure
    .input(z.object({ name: z.string().trim().min(1).max(255) }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.codespaces.deleteSecretForAuthenticatedUser({ secret_name: input.name }),
      );
      return { deleted: true };
    }),

  githubCopilotOrgs: protectedProcedure.query(async ({ ctx }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data: orgs } = await runGithub(() =>
      octokit.rest.orgs.listForAuthenticatedUser({ per_page: 100 }),
    );
    return Promise.all(
      orgs.map(async (org) => {
        try {
          const { data } = await octokit.rest.copilot.getCopilotOrganizationDetails({
            org: org.login,
          });
          return {
            org: org.login,
            avatarUrl: org.avatar_url,
            available: true as const,
            note: null as string | null,
            plan: data.plan_type ?? null,
            seatBreakdown: data.seat_breakdown
              ? {
                  total: data.seat_breakdown.total,
                  addedThisCycle: data.seat_breakdown.added_this_cycle,
                  pendingInvitation: data.seat_breakdown.pending_invitation,
                  pendingCancellation: data.seat_breakdown.pending_cancellation,
                  activeThisCycle: data.seat_breakdown.active_this_cycle,
                  inactiveThisCycle: data.seat_breakdown.inactive_this_cycle,
                }
              : null,
            publicCodeSuggestions: data.public_code_suggestions ?? null,
            seatManagementSetting: data.seat_management_setting ?? null,
            ideAgent: data.ide_agent ?? null,
            platformAgent: data.platform_agent ?? null,
            cli: data.cli ?? null,
          };
        } catch (error) {
          const status = (error as { status?: number })?.status;
          return {
            org: org.login,
            avatarUrl: org.avatar_url,
            available: false as const,
            note:
              status === 404
                ? 'No Copilot subscription, or not visible to your token.'
                : 'Copilot details are not readable with your token (needs org admin / manage_billing:copilot).',
            plan: null,
            seatBreakdown: null,
            publicCodeSuggestions: null,
            seatManagementSetting: null,
            ideAgent: null,
            platformAgent: null,
            cli: null,
          };
        }
      }),
    );
  }),

  githubCopilotSeats: protectedProcedure.input(orgInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data } = await runGithub(() =>
      octokit.rest.copilot.listCopilotSeats({ org: input.org, per_page: 100 }),
    );
    return {
      total: data.total_seats,
      seats: (data.seats ?? []).map((seat) => ({
        assignee: seat.assignee?.login ?? null,
        avatarUrl: seat.assignee?.avatar_url ?? null,
        team: seat.assigning_team?.name ?? null,
        lastActivityAt: seat.last_activity_at ?? null,
        lastActivityEditor: seat.last_activity_editor ?? null,
        createdAt: seat.created_at,
        pendingCancellationDate: seat.pending_cancellation_date ?? null,
        planType: seat.plan_type ?? null,
      })),
    };
  }),

  githubCopilotSeatAction: protectedProcedure
    .input(
      orgInput.extend({
        usernames: z.array(z.string().trim().min(1).max(39)).min(1).max(100),
        action: z.enum(['add', 'cancel']),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const error = validateCopilotUsernames(input.usernames);
      if (error) throw new Error(error);
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const seatsCreated = await runGithub(async () => {
        if (input.action === 'add') {
          const { data } = await octokit.rest.copilot.addCopilotSeatsForUsers({
            org: input.org,
            selected_usernames: input.usernames,
          });
          return data.seats_created ?? 0;
        }
        await octokit.rest.copilot.cancelCopilotSeatAssignmentForUsers({
          org: input.org,
          selected_usernames: input.usernames,
        });
        return 0;
      });
      return { seatsCreated };
    }),
};
