import type { SimpleIcon } from '@dockflow/lib/brand-icons';
import type { ContextItem } from '@dockflow/lib/context-bus-core';
import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import type { editor } from 'monaco-editor';
import type { ComponentType, ReactNode } from 'react';
import type { RunnerOs } from '../../functions/github-actions';
import type { CommitOpKind } from '../../functions/github-commit-ops';
import type {
  OrgActionsEnabled,
  OrgAllowedActions,
  OrgPrivilegeValue,
} from '../../functions/github-org-settings';
import type { MergeState } from '../../functions/github-pr-readiness';
import type { WikiPageKind } from '../../functions/github-wiki';

/** Projects error classification (server github-projects-errors). */
export type GithubProjectsErrorKind =
  | 'not-connected'
  | 'insufficient-scope'
  | 'unauthorized'
  | 'rate-limited'
  | 'not-found'
  | 'upstream';

/** One security alert row (githubSecurityAlerts). */
export interface ForgeSecurityAlertItem {
  number: number;
  state: string;
  createdAt: string;
  updatedAt: string;
  url: string;
  summary: string;
  severity: string | null;
  detail: string;
}

/** Signed-in user the Repository panel gate needs. */
export interface ForgeSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/** Density of the unified Repository surface (tab vs sidebar). */
export type ForgeDensity = 'compact' | 'comfortable';

/** Active repository context the shell store mirrors (repo selector). */
export interface ForgeActiveRepo {
  id: string;
  label: string;
  fullName: string | null;
}

/**
 * One server query procedure the panel calls through React Query:
 * the client registers the real tRPC procedure, whose queryOptions /
 * queryKey / queryFilter keep the cache keys identical to the shell's
 * (forge invalidation predicates match on them). Input/output shapes
 * below are declared from the forge server procedures' answers; the
 * client glue asserts the real router shapes against every one of
 * them, so drift fails typecheck at registration, never at runtime.
 */
export interface ForgeQueryProcedure<Input, Output> {
  queryOptions: (
    ...args: [Input] extends [void]
      ? [options?: Partial<UseQueryOptions<Output, Error, Output, readonly unknown[]>>]
      : [
          input: Input,
          options?: Partial<UseQueryOptions<Output, Error, Output, readonly unknown[]>>,
        ]
  ) => UseQueryOptions<Output, Error, Output, readonly unknown[]> & {
    queryKey: readonly unknown[];
  };
  queryKey: (...args: [Input] extends [void] ? [] : [input?: Partial<Input>]) => readonly unknown[];
  queryFilter: (...args: [Input] extends [void] ? [] : [input?: Partial<Input>]) => {
    queryKey: readonly unknown[];
  };
}

/** One server mutation procedure, same registration contract as queries. */
export interface ForgeMutationProcedure<Input, Output> {
  mutationOptions: (
    options?: UseMutationOptions<Output, Error, Input>,
  ) => UseMutationOptions<Output, Error, Input>;
}

/** Namespace invalidation filter (trpc.<namespace>.pathFilter()). */
export interface ForgePathFilter {
  pathFilter: () => { queryKey: readonly unknown[] };
}

/**
 * Server API the Repository panel syncs through: every integrations,
 * githubAuth and repos procedure it calls, named as in the router,
 * plus the git/files namespace filters the repo selector invalidates.
 * The client registers the tRPC-backed implementation; the plugin
 * never imports the client, the auth client or the router type
 * (multipackage dependency direction).
 */
export interface ForgeApi {
  integrations: ForgePathFilter & {
    githubActionRun: ForgeQueryProcedure<
      { owner: string; repo: string; runId: number },
      {
        id: number;
        name: string;
        displayTitle: string;
        runNumber: number;
        status: string | null;
        conclusion: string | null;
        branch: string | null;
        event: string;
        actor: { login: string; avatarUrl: string } | null;
        createdAt: string;
        url: string;
        jobs: {
          id: number;
          name: string;
          status: 'pending' | 'in_progress' | 'queued' | 'completed' | 'requested' | 'waiting';
          conclusion:
            | 'action_required'
            | 'cancelled'
            | 'failure'
            | 'neutral'
            | 'skipped'
            | 'success'
            | 'timed_out'
            | null;
          startedAt: string;
          completedAt: string | null;
          url: string | null;
          steps: {
            name: string;
            status: 'in_progress' | 'queued' | 'completed';
            conclusion: string | null;
            number: number;
          }[];
        }[];
      }
    >;
    githubActionRuns: ForgeQueryProcedure<
      { owner: string; repo: string; page?: number | undefined; perPage?: number | undefined },
      {
        total: number;
        hasMore: boolean;
        items: {
          id: number;
          name: string;
          displayTitle: string;
          runNumber: number;
          status: string | null;
          conclusion: string | null;
          branch: string | null;
          event: string;
          actor: { login: string; avatarUrl: string } | null;
          createdAt: string;
          updatedAt: string;
          url: string;
        }[];
      }
    >;
    githubActionsCaches: ForgeQueryProcedure<
      { owner: string; repo: string; page?: number | undefined; perPage?: number | undefined },
      {
        items: {
          id?: number;
          createdAt?: string;
          ref?: string;
          key?: string;
          size?: number;
          lastAccessedAt?: string;
        }[];
        total: number;
        usageBytes: number | null;
        usageCount: number | null;
      }
    >;
    githubActionsPermissions: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        enabled: boolean;
        allowedActions: 'all' | 'local_only' | 'selected' | null;
        shaPinningRequired: boolean;
        defaultWorkflowPermissions: 'read' | 'write';
        canApprovePullRequestReviews: boolean;
      }
    >;
    githubActionsSecrets: ForgeQueryProcedure<
      {
        owner: string;
        repo: string;
        scope?: 'repo' | 'org' | 'environment' | undefined;
        environment?: string | undefined;
      },
      { items: { name: string; createdAt: string; updatedAt: string; visibility: string | null }[] }
    >;
    githubActionsUsage: ForgeQueryProcedure<
      { owner: string; repo: string; runs?: number | undefined },
      {
        jobs: number;
        jobMinutes: number;
        billableMinutes: number;
        byOs: { os: RunnerOs; jobs: number; jobMinutes: number; billableMinutes: number }[];
        private: boolean;
        runs: number;
        windowFrom: string | null;
        windowTo: string | null;
        conclusions: { conclusion: string; count: number }[];
      }
    >;
    githubActionsVariables: ForgeQueryProcedure<
      {
        owner: string;
        repo: string;
        scope?: 'repo' | 'org' | 'environment' | undefined;
        environment?: string | undefined;
      },
      {
        items: {
          name: string;
          value: string;
          createdAt: string;
          updatedAt: string;
          visibility: string | null;
        }[];
      }
    >;
    githubAddCollaborator: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        username: string;
        permission: 'push' | 'admin' | 'triage' | 'pull' | 'maintain';
      },
      { invited: boolean }
    >;
    githubAddEmail: ForgeMutationProcedure<
      { email: string },
      { email: string; verified: boolean }[]
    >;
    githubAddGpgKey: ForgeMutationProcedure<
      { armoredPublicKey: string },
      { id: number; keyId: string }
    >;
    githubAddProjectDraft: ForgeMutationProcedure<
      { projectId: string; title: string; body?: string | undefined },
      { itemId: string }
    >;
    githubAddProjectItem: ForgeMutationProcedure<
      {
        projectId: string;
        repository: { owner: string; repo: string };
        number: number;
        kind: 'pull' | 'issue';
      },
      { itemId: string }
    >;
    githubAddSocialAccount: ForgeMutationProcedure<
      { url: string },
      { provider: string; url: string }[]
    >;
    githubAddSshKey: ForgeMutationProcedure<
      { title: string; key: string; kind?: 'authentication' | 'signing' | undefined },
      { id: number; title: string }
    >;
    githubAddSubIssue: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        number: number;
        subOwner: string;
        subRepo: string;
        subNumber: number;
        replaceParent?: boolean | undefined;
      },
      {
        subIssue: {
          number: number;
          id: number;
          url: string;
          title: string;
          state: string;
          assignees: ({ login: string; avatarUrl: string } | null)[];
          repoFullName: string | null;
        };
      }
    >;
    githubAddTeamMember: ForgeMutationProcedure<
      {
        org: string;
        teamSlug: string;
        username: string;
        role?: 'member' | 'maintainer' | undefined;
      },
      { state: 'pending' | 'active'; role: 'member' | 'maintainer' }
    >;
    githubAdvisories: ForgeQueryProcedure<
      {
        owner: string;
        repo: string;
        state?: 'closed' | 'published' | 'triage' | 'draft' | undefined;
      },
      {
        items: {
          ghsaId: string;
          cveId: string | null;
          summary: string;
          description: string;
          severity: string | null;
          state: string;
          author: { login: string; avatarUrl: string } | null;
          createdAt: string | null;
          updatedAt: string | null;
          publishedAt: string | null;
          vulnerabilities: {
            ecosystem: string;
            name: string;
            vulnerableVersionRange: string;
            patchedVersions: string;
          }[];
          cweIds: string[];
          cvssVector: string | null;
          cvssScore: number | null;
        }[];
        unavailable: string | null;
      }
    >;
    githubApplySuggestion: ForgeMutationProcedure<
      { owner: string; repo: string; number: number; commentId: number },
      { commitSha: string | null; commitUrl: string | null; path: string }
    >;
    githubArchiveProjectItem: ForgeMutationProcedure<
      { projectId: string; itemId: string; archived: boolean },
      { archived: boolean }
    >;
    githubAssignActors: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        number: number;
        kind: 'pull' | 'issue';
        addActorIds?: string[] | undefined;
        removeActorIds?: string[] | undefined;
      },
      { added: number; removed: number }
    >;
    githubAssignableUsers: ForgeQueryProcedure<
      { owner: string; repo: string },
      { items: ({ login: string; avatarUrl: string } | null)[] }
    >;
    githubBlockUser: ForgeMutationProcedure<{ login: string }, { blocked: string }>;
    githubBlockedUsers: ForgeQueryProcedure<void, ({ login: string; avatarUrl: string } | null)[]>;
    githubBranchProtection: ForgeQueryProcedure<
      { owner: string; repo: string; branch: string },
      | {
          protected: true;
          requiredStatusChecks: { contexts: string[]; strict?: boolean } | null;
          requiredReviews: {
            count: number;
            dismissStale: boolean;
            codeOwnerReviews: boolean;
          } | null;
          enforceAdmins: boolean;
          requiredLinearHistory: boolean;
          allowForcePushes: boolean;
          allowDeletions: boolean;
          requiredConversationResolution: boolean;
        }
      | { protected: false }
    >;
    githubBranches: ForgeQueryProcedure<
      { owner: string; repo: string },
      { name: string; sha: string; protected: boolean }[]
    >;
    githubBypassRequests: ForgeQueryProcedure<
      {
        owner: string;
        repo: string;
        status?: 'expired' | 'denied' | 'open' | 'completed' | 'cancelled' | 'approved' | undefined;
      },
      {
        items: {
          number: number;
          id: number;
          createdAt: string | null;
          expiresAt: string | null;
          status: string;
          responses: { id: number; reviewer: string; status: string; createdAt: string | null }[];
          comment: string;
          locations: string[];
          requester: string;
          secretTypes: string[];
        }[];
        unavailable: string | null;
      }
    >;
    githubCancelWorkflowRun: ForgeMutationProcedure<
      { owner: string; repo: string; runId: number },
      { ok: boolean }
    >;
    githubCheckDetail: ForgeQueryProcedure<
      { owner: string; repo: string; checkRunId: number },
      {
        id: number;
        name: string;
        status: 'pending' | 'in_progress' | 'queued' | 'completed' | 'requested' | 'waiting';
        completedAt: string | null;
        output: {
          title: string | null;
          summary: string | null;
          text: string | null;
          annotationsCount: number;
        };
        appName: string | null;
        conclusion:
          | 'action_required'
          | 'cancelled'
          | 'failure'
          | 'neutral'
          | 'skipped'
          | 'success'
          | 'timed_out'
          | null;
        headSha: string;
        startedAt: string | null;
        detailsUrl: string | null;
        annotations: {
          path: string;
          startLine: number;
          endLine: number;
          annotationLevel: string | null;
          title: string | null;
          message: string | null;
          rawDetails: string | null;
        }[];
        annotationSummary: { total: number; failure: number; warning: number; notice: number };
        actionsRunId: number | null;
      }
    >;
    githubCherryPickCommit: ForgeMutationProcedure<
      { owner: string; repo: string; sha: string; targetBranch: string },
      {
        kind: CommitOpKind;
        branch: string;
        baseBranch: string;
        commitSha: string;
        pullNumber: number;
        pullTitle: string;
      }
    >;
    githubCodeSearch: ForgeQueryProcedure<
      {
        query: string;
        page?: number | undefined;
        perPage?: number | undefined;
        owner?: string | undefined;
        repo?: string | undefined;
      },
      {
        total: number;
        incomplete: boolean;
        items: {
          name: string;
          path: string;
          sha: string;
          repoFullName: string;
          fragments: string[];
        }[];
      }
    >;
    githubCodeqlSetup: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        setup: {
          state: 'not-configured' | 'configured';
          languages: (
            | 'actions'
            | 'go'
            | 'swift'
            | 'typescript'
            | 'javascript'
            | 'python'
            | 'ruby'
            | 'csharp'
            | 'c-cpp'
            | 'java-kotlin'
            | 'javascript-typescript'
          )[];
          querySuite: 'default' | 'extended';
          threatModel: 'remote' | 'remote_and_local';
          schedule: 'weekly' | null;
          updatedAt: string | null;
        } | null;
        unavailable: string | null;
      }
    >;
    githubCodespaceAction: ForgeMutationProcedure<
      { name: string; action: 'delete' | 'start' | 'stop' },
      | {
          name: string;
          displayName: string;
          state: string;
          webUrl: string;
          repository: string;
          branch: string | null;
          hasUnpushedChanges: boolean;
          hasUncommittedChanges: boolean;
          machine: {
            name: string;
            displayName: string;
            cpus: number;
            memoryGb: number;
            storageGb: number;
          } | null;
          idleTimeoutMinutes: number | null;
          retentionExpiresAt: string | null;
          lastUsedAt: string | null;
          createdAt: string;
          billableOwner: string | null;
          devcontainerPath: string | null;
        }
      | { name: string; state: string }
    >;
    githubCodespaceMachines: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        name: string;
        displayName: string;
        cpus: number;
        memoryGb: number;
        storageGb: number;
        prebuildAvailability: 'in_progress' | 'ready' | 'none' | null;
      }[]
    >;
    githubCodespaceSecrets: ForgeQueryProcedure<
      void,
      {
        name: string;
        visibility: 'all' | 'private' | 'selected';
        selectedRepositoriesUrl: string;
        createdAt: string;
        updatedAt: string;
      }[]
    >;
    githubCodespaces: ForgeQueryProcedure<
      void,
      {
        name: string;
        displayName: string;
        state: string;
        webUrl: string;
        repository: string;
        branch: string | null;
        hasUnpushedChanges: boolean;
        hasUncommittedChanges: boolean;
        machine: {
          name: string;
          displayName: string;
          cpus: number;
          memoryGb: number;
          storageGb: number;
        } | null;
        idleTimeoutMinutes: number | null;
        retentionExpiresAt: string | null;
        lastUsedAt: string | null;
        createdAt: string;
        billableOwner: string | null;
        devcontainerPath: string | null;
      }[]
    >;
    githubCollaborators: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        teams: { id: number; name: string; slug: string; permission: string; privacy?: string }[];
        invitations: {
          id: number;
          createdAt: string;
          permission: 'admin' | 'read' | 'write' | 'triage' | 'maintain';
          invitee: { login: string; avatarUrl: string } | null;
          inviter: { login: string; avatarUrl: string } | null;
          expired?: boolean;
        }[];
        collaborators: {
          user: { login: string; avatarUrl: string } | null;
          permission: string;
          permissions: {
            pull: boolean;
            triage?: boolean;
            push: boolean;
            maintain?: boolean;
            admin: boolean;
          } | null;
        }[];
      }
    >;
    githubComment: ForgeMutationProcedure<
      { owner: string; repo: string; number: number; body: string },
      {
        id: number;
        createdAt: string;
        url: string;
        body: string;
        author: { login: string; avatarUrl: string } | null;
      }
    >;
    githubCommentDiscussion: ForgeMutationProcedure<
      { discussionId: string; body: string; replyToId?: string | undefined },
      { id: string }
    >;
    githubCommentGist: ForgeMutationProcedure<
      { id: string; body: string },
      {
        id: number;
        body: string;
        author: { login: string; avatarUrl: string } | null;
        createdAt: string;
      }
    >;
    githubCommit: ForgeQueryProcedure<
      { owner: string; repo: string; sha: string },
      {
        date: string | null;
        verified: boolean;
        author: { login: string; avatarUrl: string } | null;
        message: string;
        checks: {
          id: number;
          name: string;
          status: 'pending' | 'in_progress' | 'queued' | 'completed' | 'requested' | 'waiting';
          conclusion:
            | 'action_required'
            | 'cancelled'
            | 'failure'
            | 'neutral'
            | 'skipped'
            | 'success'
            | 'timed_out'
            | null;
        }[];
        sha: string;
        files: {
          filename: string;
          status: 'modified' | 'added' | 'removed' | 'renamed' | 'copied' | 'changed' | 'unchanged';
          additions: number;
          deletions: number;
          patch: string | null;
        }[];
        parents: string[];
        committerName: string | null;
        committerDate: string | null;
        stats: { additions: number; deletions: number; total: number } | null;
        authorName: string;
        verificationReason: string | null;
      }
    >;
    githubCommitComments: ForgeQueryProcedure<
      {
        owner: string;
        repo: string;
        sha: string;
        page?: number | undefined;
        perPage?: number | undefined;
      },
      {
        id: number;
        body: string;
        user: { login: string; avatarUrl: string } | null;
        path: string | null;
        line: number | null;
        createdAt: string;
        reactions: { total: number; plusOne: number; heart: number } | null;
      }[]
    >;
    githubCommits: ForgeQueryProcedure<
      {
        owner: string;
        repo: string;
        page?: number | undefined;
        perPage?: number | undefined;
        ref?: string | undefined;
        path?: string | undefined;
      },
      {
        hasMore: boolean;
        items: {
          sha: string;
          message: string;
          author: { login: string; avatarUrl: string } | null;
          authorName: string;
          date: string | null;
          verified: boolean;
          url: string;
        }[];
      }
    >;
    githubCompare: ForgeQueryProcedure<
      { owner: string; repo: string; base: string; head: string },
      {
        status: 'diverged' | 'ahead' | 'behind' | 'identical';
        aheadBy: number;
        behindBy: number;
        totalCommits: number;
        commits: {
          sha: string;
          message: string;
          author: { login: string; avatarUrl: string } | null;
          authorName: string;
          date: string | null;
          verified: boolean;
          verificationReason: string | null;
          parents: string[];
        }[];
        files: {
          filename: string;
          status: 'modified' | 'added' | 'removed' | 'renamed' | 'copied' | 'changed' | 'unchanged';
          additions: number;
          deletions: number;
          patch: string | null;
        }[];
      }
    >;
    githubConvertIssueToDiscussion: ForgeMutationProcedure<
      { owner: string; repo: string; number: number; categoryId: string },
      {
        discussion: { number: number; url: string; title: string };
        warnings: string[];
        plan: {
          reason: string;
          ok: boolean;
          errors: string[];
          nativeConvertSupportedViaApi: false;
          preserved: string[];
          notPreserved: string[];
        };
      }
    >;
    githubConvertProjectDraft: ForgeMutationProcedure<
      { itemId: string; repository: { owner: string; repo: string } },
      { converted: boolean }
    >;
    githubCopilotOrgs: ForgeQueryProcedure<
      void,
      (
        | {
            org: string;
            avatarUrl: string;
            available: false;
            note: string;
            plan: null;
            seatBreakdown: null;
            publicCodeSuggestions: null;
            seatManagementSetting: null;
            ideAgent: null;
            platformAgent: null;
            cli: null;
          }
        | {
            avatarUrl: string;
            note: string | null;
            org: string;
            available: true;
            plan: 'enterprise' | 'business' | null;
            seatBreakdown: {
              total?: number;
              addedThisCycle?: number;
              pendingInvitation?: number;
              pendingCancellation?: number;
              activeThisCycle?: number;
              inactiveThisCycle?: number;
            } | null;
            publicCodeSuggestions: 'block' | 'allow' | 'unconfigured';
            seatManagementSetting: 'disabled' | 'unconfigured' | 'assign_all' | 'assign_selected';
            ideAgent: Record<string, never> | null;
            platformAgent: Record<string, never> | null;
            cli: 'enabled' | 'disabled' | 'unconfigured' | null;
          }
      )[]
    >;
    githubCopilotSeatAction: ForgeMutationProcedure<
      { org: string; usernames: string[]; action: 'cancel' | 'add' },
      { seatsCreated: number }
    >;
    githubCopilotSeats: ForgeQueryProcedure<
      { org: string },
      {
        seats: {
          assignee: string | null;
          avatarUrl: string | null;
          team: string | null;
          lastActivityAt: string | null;
          lastActivityEditor: string | null;
          createdAt: string;
          pendingCancellationDate: string | null;
          planType: 'unknown' | 'enterprise' | 'business' | null;
        }[];
        total?: number;
      }
    >;
    githubCopyProject: ForgeMutationProcedure<
      {
        projectId: string;
        title: string;
        ownerLogin?: string | undefined;
        includeDraftIssues?: boolean | undefined;
      },
      {
        number: number;
        id: string;
        updatedAt: string;
        public: boolean;
        url: string;
        title: string;
        closed: boolean;
        ownerLogin: string;
        shortDescription: string;
        template: boolean;
        ownerType: string;
        itemCount: number;
      }
    >;
    githubCreateAdvisory: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        summary: string;
        description?: string | undefined;
        severity?: 'low' | 'medium' | 'high' | 'critical' | undefined;
        cweIds?: string | undefined;
        vulnerabilities?:
          | {
              ecosystem:
                | 'actions'
                | 'composer'
                | 'other'
                | 'rubygems'
                | 'npm'
                | 'pip'
                | 'maven'
                | 'nuget'
                | 'go'
                | 'rust'
                | 'erlang'
                | 'pub'
                | 'swift';
              name: string;
              vulnerableVersionRange?: string | undefined;
              patchedVersions?: string | undefined;
            }[]
          | undefined;
      },
      {
        ghsaId: string;
        cveId: string | null;
        summary: string;
        description: string;
        severity: string | null;
        state: string;
        author: { login: string; avatarUrl: string } | null;
        createdAt: string | null;
        updatedAt: string | null;
        publishedAt: string | null;
        vulnerabilities: {
          ecosystem: string;
          name: string;
          vulnerableVersionRange: string;
          patchedVersions: string;
        }[];
        cweIds: string[];
        cvssVector: string | null;
        cvssScore: number | null;
      }
    >;
    githubCreateBranch: ForgeMutationProcedure<
      { owner: string; repo: string; branch: string; fromRef?: string | undefined },
      { name: string; sha: string }
    >;
    githubCreateCodespace: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        branch?: string | undefined;
        machine?: string | undefined;
        displayName?: string | undefined;
        idleTimeoutMinutes?: number | undefined;
        retentionPeriodMinutes?: number | undefined;
        devcontainerPath?: string | undefined;
      },
      {
        name: string;
        displayName: string;
        state: string;
        webUrl: string;
        repository: string;
        branch: string | null;
        hasUnpushedChanges: boolean;
        hasUncommittedChanges: boolean;
        machine: {
          name: string;
          displayName: string;
          cpus: number;
          memoryGb: number;
          storageGb: number;
        } | null;
        idleTimeoutMinutes: number | null;
        retentionExpiresAt: string | null;
        lastUsedAt: string | null;
        createdAt: string;
        billableOwner: string | null;
        devcontainerPath: string | null;
      }
    >;
    githubCreateCommitComment: ForgeMutationProcedure<
      { owner: string; repo: string; sha: string; body?: string | undefined },
      { id: number }
    >;
    githubCreateDeployKey: ForgeMutationProcedure<
      { owner: string; repo: string; title: string; key: string; readOnly?: boolean | undefined },
      { id: number; title: string }
    >;
    githubCreateDiscussion: ForgeMutationProcedure<
      { repositoryId: string; categoryId: string; title: string; body: string },
      { number: number }
    >;
    githubCreateGist: ForgeMutationProcedure<
      {
        files: { filename: string; content: string }[];
        description?: string | undefined;
        public?: boolean | undefined;
      },
      { id: string }
    >;
    githubCreateIssue: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        title: string;
        body?: string | undefined;
        labels?: string[] | undefined;
        assignees?: string[] | undefined;
      },
      { number: number; url: string }
    >;
    githubCreateLabel: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        name: string;
        color?: string | undefined;
        description?: string | undefined;
      },
      { id: number; name: string; color: string; description: string | null; default: boolean }
    >;
    githubCreateLinkedBranch: ForgeMutationProcedure<
      { owner: string; repo: string; number: number; name: string; baseRef?: string | undefined },
      { branch: string; baseRef: string }
    >;
    githubCreateMilestone: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        title: string;
        description?: string | undefined;
        dueOn?: string | undefined;
      },
      {
        number: number;
        title: string;
        description: string | null;
        state: string;
        openIssues: number;
        closedIssues: number;
        dueOn: string | null;
      }
    >;
    githubCreatePendingReview: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        number: number;
        body?: string | undefined;
        comments?:
          | { path: string; line: number; side: 'LEFT' | 'RIGHT'; body: string }[]
          | undefined;
      },
      { id: number; state: string }
    >;
    githubCreateProject: ForgeMutationProcedure<
      {
        title: string;
        ownerLogin?: string | undefined;
        repository?: { owner: string; repo: string } | undefined;
      },
      {
        number: number;
        id: string;
        updatedAt: string;
        public: boolean;
        url: string;
        title: string;
        closed: boolean;
        ownerLogin: string;
        shortDescription: string;
        template: boolean;
        ownerType: string;
        itemCount: number;
      }
    >;
    githubCreateProjectField: ForgeMutationProcedure<
      {
        projectId: string;
        name: string;
        dataType: 'SINGLE_SELECT' | 'ITERATION' | 'DATE' | 'TEXT' | 'NUMBER';
        options?:
          | {
              name: string;
              id?: string | undefined;
              description?: string | undefined;
              color?:
                | 'GRAY'
                | 'BLUE'
                | 'GREEN'
                | 'YELLOW'
                | 'ORANGE'
                | 'RED'
                | 'PINK'
                | 'PURPLE'
                | undefined;
            }[]
          | undefined;
        iterationDurationDays?: number | undefined;
        iterationStartDate?: string | undefined;
        iterationCount?: number | undefined;
      },
      {
        id: string;
        name: string;
        dataType: string;
        options: { id: string; name: string; description: string; color: string }[];
        iterations: { duration: number; id: string; title: string; startDate: string }[];
      }
    >;
    githubCreateProjectStatusUpdate: ForgeMutationProcedure<
      {
        projectId: string;
        body?: string | undefined;
        status?: 'ON_TRACK' | 'AT_RISK' | 'OFF_TRACK' | 'COMPLETE' | 'INACTIVE' | undefined;
        startDate?: string | undefined;
        targetDate?: string | undefined;
      },
      { id: string }
    >;
    githubCreatePullRequest: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        title: string;
        head: string;
        base: string;
        body?: string | undefined;
        draft?: boolean | undefined;
        labels?: string[] | undefined;
        reviewers?: string[] | undefined;
        dryRun?: boolean | undefined;
      },
      { number: number; url: string; dryRun: true } | { number: number; url: string; dryRun: false }
    >;
    githubCreateRelease: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        tag: string;
        target?: string | undefined;
        name?: string | undefined;
        body?: string | undefined;
        draft?: boolean | undefined;
        prerelease?: boolean | undefined;
        generateNotes?: boolean | undefined;
      },
      {
        id: number;
        tag: string;
        name: string | null;
        body: string;
        draft: boolean;
        prerelease: boolean;
        target: string;
        author: { login: string; avatarUrl: string } | null;
        createdAt: string;
        publishedAt: string | null;
        url: string;
        assets: {
          id: number;
          name: string;
          label: string | null;
          size: number;
          downloads: number;
          contentType: string;
          downloadUrl: string;
        }[];
      }
    >;
    githubCreateRepo: ForgeMutationProcedure<
      {
        name: string;
        description?: string | undefined;
        private?: boolean | undefined;
        autoInit?: boolean | undefined;
        gitignoreTemplate?: string | undefined;
        licenseTemplate?: string | undefined;
        org?: string | undefined;
      },
      { fullName: string; url: string }
    >;
    githubCreateRuleset: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        name: string;
        rules: (
          | 'update'
          | 'creation'
          | 'pull_request'
          | 'required_status_checks'
          | 'required_linear_history'
          | 'deletion'
          | 'required_signatures'
          | 'non_fast_forward'
        )[];
        target?: 'tag' | 'branch' | undefined;
        enforcement?: 'disabled' | 'active' | 'evaluate' | undefined;
        include?: string[] | undefined;
        exclude?: string[] | undefined;
        requiredApprovingReviewCount?: number | undefined;
      },
      { id: number; name: string }
    >;
    githubCreateSubIssue: ForgeMutationProcedure<
      { owner: string; repo: string; number: number; title: string; body?: string | undefined },
      {
        subIssue: {
          number: number;
          id: number;
          url: string;
          title: string;
          state: string;
          assignees: ({ login: string; avatarUrl: string } | null)[];
          repoFullName: string | null;
        };
      }
    >;
    githubCreateTag: ForgeMutationProcedure<
      { owner: string; repo: string; tag: string; sha: string; message?: string | undefined },
      { name: string; sha: string; annotated: boolean }
    >;
    githubCreateTeam: ForgeMutationProcedure<
      {
        org: string;
        name: string;
        description?: string | undefined;
        privacy?: 'secret' | 'closed' | undefined;
        parentTeamId?: number | undefined;
      },
      { id: number; slug: string; name: string }
    >;
    githubCreateWebhook: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        url: string;
        contentType?: 'json' | 'form' | undefined;
        secret?: string | undefined;
        insecureSsl?: boolean | undefined;
        events?: string[] | undefined;
        active?: boolean | undefined;
      },
      { id: number }
    >;
    githubDeleteActionsCache: ForgeMutationProcedure<
      { owner: string; repo: string; cacheId: number },
      { ok: boolean }
    >;
    githubDeleteActionsSecret: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        name: string;
        scope?: 'repo' | 'org' | 'environment' | undefined;
        environment?: string | undefined;
      },
      { deleted: boolean }
    >;
    githubDeleteActionsVariable: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        name: string;
        scope?: 'repo' | 'org' | 'environment' | undefined;
        environment?: string | undefined;
      },
      { deleted: boolean }
    >;
    githubDeleteArtifact: ForgeMutationProcedure<
      { owner: string; repo: string; artifactId: number },
      { ok: boolean }
    >;
    githubDeleteBranch: ForgeMutationProcedure<
      { owner: string; repo: string; branch: string },
      { deleted: string }
    >;
    githubDeleteCodespaceSecret: ForgeMutationProcedure<{ name: string }, { deleted: boolean }>;
    githubDeleteComment: ForgeMutationProcedure<
      { owner: string; repo: string; commentId: number },
      { commentId: number; deleted: boolean }
    >;
    githubDeleteDeployKey: ForgeMutationProcedure<
      { owner: string; repo: string; keyId: number },
      { deleted: boolean }
    >;
    githubDeleteDiscussionComment: ForgeMutationProcedure<{ commentId: string }, { ok: boolean }>;
    githubDeleteEmail: ForgeMutationProcedure<{ email: string }, { deleted: boolean }>;
    githubDeleteEnvironment: ForgeMutationProcedure<
      { owner: string; repo: string; name: string },
      { deleted: boolean }
    >;
    githubDeleteFile: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        path: string;
        message: string;
        sha: string;
        branch?: string | undefined;
      },
      { commitSha: string | null; path: string }
    >;
    githubDeleteGist: ForgeMutationProcedure<{ id: string }, { ok: boolean }>;
    githubDeleteGpgKey: ForgeMutationProcedure<{ id: number }, { deleted: boolean }>;
    githubDeleteInvitation: ForgeMutationProcedure<
      { owner: string; repo: string; invitationId: number },
      { deleted: boolean }
    >;
    githubDeleteLabel: ForgeMutationProcedure<
      { owner: string; repo: string; name: string },
      { name: string; deleted: boolean }
    >;
    githubDeleteNotificationSubscription: ForgeMutationProcedure<
      { threadId: string },
      { ok: boolean }
    >;
    githubDeletePackage: ForgeMutationProcedure<
      {
        owner: string;
        packageType: 'container' | 'rubygems' | 'npm' | 'maven' | 'nuget' | 'docker';
        packageName: string;
      },
      { deleted: string }
    >;
    githubDeletePackageVersion: ForgeMutationProcedure<
      {
        owner: string;
        packageType: 'container' | 'rubygems' | 'npm' | 'maven' | 'nuget' | 'docker';
        packageName: string;
        versionId: number;
      },
      { deletedVersionId: number }
    >;
    githubDeletePages: ForgeMutationProcedure<
      { owner: string; repo: string },
      { deleted: boolean }
    >;
    githubDeletePendingReview: ForgeMutationProcedure<
      { owner: string; repo: string; number: number; reviewId: number },
      { ok: boolean }
    >;
    githubDeleteProject: ForgeMutationProcedure<{ projectId: string }, { deleted: boolean }>;
    githubDeleteProjectField: ForgeMutationProcedure<{ fieldId: string }, { deleted: boolean }>;
    githubDeleteProjectItem: ForgeMutationProcedure<
      { projectId: string; itemId: string },
      { deleted: boolean }
    >;
    githubDeleteProjectStatusUpdate: ForgeMutationProcedure<
      { statusUpdateId: string },
      { deleted: boolean }
    >;
    githubDeleteProjectWorkflow: ForgeMutationProcedure<
      { workflowId: string },
      { deleted: boolean }
    >;
    githubDeleteRelease: ForgeMutationProcedure<
      { owner: string; repo: string; releaseId: number },
      { ok: boolean }
    >;
    githubDeleteReleaseAsset: ForgeMutationProcedure<
      { owner: string; repo: string; assetId: number },
      { ok: boolean }
    >;
    githubDeleteRepo: ForgeMutationProcedure<
      { owner: string; repo: string; confirmName: string },
      { deleted: boolean }
    >;
    githubDeleteReviewComment: ForgeMutationProcedure<
      { owner: string; repo: string; commentId: number },
      { ok: boolean }
    >;
    githubDeleteRuleset: ForgeMutationProcedure<
      { owner: string; repo: string; rulesetId: number },
      { deleted: boolean }
    >;
    githubDeleteSocialAccount: ForgeMutationProcedure<{ url: string }, { deleted: boolean }>;
    githubDeleteSshKey: ForgeMutationProcedure<
      { id: number; kind: 'authentication' | 'signing' },
      { deleted: boolean }
    >;
    githubDeleteTag: ForgeMutationProcedure<
      { owner: string; repo: string; tag: string },
      { deleted: string }
    >;
    githubDeleteTeam: ForgeMutationProcedure<{ org: string; teamSlug: string }, { ok: boolean }>;
    githubDeleteWebhook: ForgeMutationProcedure<
      { owner: string; repo: string; hookId: number },
      { deleted: boolean }
    >;
    githubDeleteWorkflowRun: ForgeMutationProcedure<
      { owner: string; repo: string; runId: number },
      { ok: boolean }
    >;
    githubDependabotConfig: ForgeQueryProcedure<
      { owner: string; repo: string },
      { config: { path: string; content: string; sha: string } | null; problems: string[] }
    >;
    githubDependabotCreateFixPr: ForgeMutationProcedure<
      { owner: string; repo: string; number: number },
      { number: number; url: string; branch: string; from: string; to: string }
    >;
    githubDependencyGraph: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        unavailable: string | null;
        graph: {
          total: number;
          truncated: boolean;
          documentName: string;
          packages: {
            name: string;
            version: string;
            license: string | null;
            purl: string | null;
            supplier: string | null;
          }[];
        } | null;
      }
    >;
    githubDependencyReview: ForgeQueryProcedure<
      { owner: string; repo: string; basehead: string },
      {
        unavailable: string | null;
        review: {
          summary: {
            added: number;
            removed: number;
            vulnerable: number;
            vulnerableAdded: string[];
          };
          changes: {
            changeType: string;
            ecosystem: string;
            name: string;
            version: string;
            scope: string | null;
            license: string | null;
            vulnerabilities: {
              severity: string;
              advisoryGhsaId: string | null;
              advisorySummary: string;
            }[];
          }[];
        } | null;
      }
    >;
    githubDeployKeys: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        items: {
          id: number;
          createdAt: string;
          verified: boolean;
          title: string;
          key: string;
          readOnly: boolean;
          lastUsed?: string | null;
        }[];
      }
    >;
    githubDiscussion: ForgeQueryProcedure<
      { owner: string; repo: string; number: number },
      {
        id: string;
        number: number;
        title: string;
        body: string;
        author: { login: string; avatarUrl: string } | null;
        category: { id: string; name: string };
        createdAt: string;
        closed: boolean;
        locked: boolean;
        upvotes: number;
        viewerHasUpvoted: boolean;
        viewerCanClose: boolean;
        viewerCanDelete: boolean;
        viewerCanLabel: boolean;
        url: string;
        labels: { id: string; name: string; color: string }[];
        reactions: { content: string; count: number; viewerHasReacted: boolean }[];
        poll: {
          question: string;
          totalVoteCount: number;
          viewerHasVoted: boolean;
          options: {
            id: string;
            option: string;
            totalVoteCount: number;
            viewerHasVoted: boolean;
          }[];
        } | null;
        comments: {
          reactions: { content: string; count: number; viewerHasReacted: boolean }[];
          replies: {
            reactions: { content: string; count: number; viewerHasReacted: boolean }[];
            isMinimized: boolean;
            minimizedReason:
              | 'SPAM'
              | 'ABUSE'
              | 'OFF_TOPIC'
              | 'OUTDATED'
              | 'DUPLICATE'
              | 'RESOLVED'
              | null;
            viewerCanMinimize: boolean;
            id: string;
            body: string;
            author: { login: string; avatarUrl: string } | null;
            createdAt: string;
            isAnswer: boolean;
            upvotes: number;
            viewerHasUpvoted: boolean;
            viewerCanUpdate: boolean;
            viewerCanDelete: boolean;
          }[];
          isMinimized: boolean;
          minimizedReason:
            | 'SPAM'
            | 'ABUSE'
            | 'OFF_TOPIC'
            | 'OUTDATED'
            | 'DUPLICATE'
            | 'RESOLVED'
            | null;
          viewerCanMinimize: boolean;
          id: string;
          body: string;
          author: { login: string; avatarUrl: string } | null;
          createdAt: string;
          isAnswer: boolean;
          upvotes: number;
          viewerHasUpvoted: boolean;
          viewerCanUpdate: boolean;
          viewerCanDelete: boolean;
        }[];
      }
    >;
    githubDiscussionLabelOptions: ForgeQueryProcedure<
      { owner: string; repo: string },
      { items: { id: string; name: string; color: string }[] }
    >;
    githubDiscussionPollVote: ForgeMutationProcedure<{ pollOptionId: string }, { ok: boolean }>;
    githubDiscussionReaction: ForgeMutationProcedure<
      {
        subjectId: string;
        content:
          | 'THUMBS_UP'
          | 'THUMBS_DOWN'
          | 'LAUGH'
          | 'HOORAY'
          | 'CONFUSED'
          | 'HEART'
          | 'ROCKET'
          | 'EYES';
        add: boolean;
      },
      { ok: boolean }
    >;
    githubDiscussionState: ForgeMutationProcedure<
      {
        discussionId: string;
        action: 'delete' | 'close' | 'reopen';
        reason?: 'OUTDATED' | 'DUPLICATE' | 'RESOLVED' | undefined;
      },
      { ok: boolean; action: 'delete' | 'close' | 'reopen' }
    >;
    githubDiscussionUpvote: ForgeMutationProcedure<
      { subjectId: string; add: boolean },
      { ok: boolean }
    >;
    githubDiscussions: ForgeQueryProcedure<
      { owner: string; repo: string; categoryId?: string | undefined },
      {
        repositoryId: string;
        categories: {
          id: string;
          name: string;
          emoji: string;
          description: string | null;
          isAnswerable: boolean;
        }[];
        items: {
          id: string;
          number: number;
          title: string;
          author: { login: string; avatarUrl: string } | null;
          category: { id: string; name: string };
          comments: number;
          upvotes: number;
          createdAt: string;
          updatedAt: string;
          closed: boolean;
          answerChosenAt: string | null;
          url: string;
        }[];
      }
    >;
    githubDismissSecurityAlert: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        kind: 'dependabot' | 'code-scanning' | 'secret-scanning';
        number: number;
        reason?: string | undefined;
        comment?: string | undefined;
      },
      | { state: 'fixed' | 'open' | 'dismissed' | 'auto_dismissed'; ok: boolean }
      | { state: 'fixed' | 'open' | 'dismissed' | null; ok: boolean }
      | { ok: boolean; state?: 'open' | 'resolved' }
    >;
    githubDispatchWorkflow: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        workflowId: string | number;
        ref: string;
        inputs?: Record<string, string> | undefined;
      },
      { ok: boolean }
    >;
    githubDownloadArtifact: ForgeMutationProcedure<
      { owner: string; repo: string; artifactId: number; name: string },
      { filename: string; dataBase64: string }
    >;
    githubDownloadReleaseAsset: ForgeMutationProcedure<
      { owner: string; repo: string; assetId: number; name: string },
      { filename: string; dataBase64: string }
    >;
    githubEmails: ForgeQueryProcedure<
      void,
      { email: string; primary: boolean; verified: boolean; visibility: string | null }[]
    >;
    githubEnvironments: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        items: {
          id: number;
          name: string;
          createdAt: string;
          updatedAt: string;
          protectionRules: {
            id: number;
            type: string;
            reviewers: {
              id: number | null;
              login: string | null;
              slug: string | null;
              type?: 'Team' | 'User';
            }[];
            waitTimer: number | null;
          }[];
          deploymentBranchPolicy: {
            protectedBranches: boolean;
            customBranchPolicies: boolean;
          } | null;
        }[];
      }
    >;
    githubExplore: ForgeQueryProcedure<
      {
        page?: number | undefined;
        perPage?: number | undefined;
        window?: 'day' | 'week' | 'month' | undefined;
        language?: string | undefined;
      },
      {
        query: string;
        note: string;
        total: number;
        items: {
          id: number;
          fullName: string;
          description: string | null;
          language: string | null;
          stars: number;
          forks: number;
          private: boolean;
          topics: string[];
          updatedAt: string;
          owner: { login: string; avatarUrl: string } | null;
        }[];
        featuredTopics: {
          name: string;
          displayName: string | null;
          shortDescription: string | null;
          featured: boolean;
          curated: boolean;
        }[];
      }
    >;
    githubFileBlame: ForgeQueryProcedure<
      { owner: string; repo: string; path: string; ref?: string | undefined },
      {
        ranges: {
          startingLine: number;
          endingLine: number;
          sha: string;
          message: string;
          date: string;
          author: { login: string; avatarUrl: string } | null;
          authorName: string | null;
        }[];
      }
    >;
    githubFilePreviewBytes: ForgeQueryProcedure<
      { owner: string; repo: string; path: string; ref?: string | undefined },
      { contentBase64: string; size: number }
    >;
    githubFollowers: ForgeQueryProcedure<
      { login: string; page?: number | undefined; perPage?: number | undefined },
      { items: ({ login: string; avatarUrl: string } | null)[]; hasMore: boolean }
    >;
    githubFollowing: ForgeQueryProcedure<
      { login: string; page?: number | undefined; perPage?: number | undefined },
      { items: ({ login: string; avatarUrl: string } | null)[]; hasMore: boolean }
    >;
    githubForkGist: ForgeMutationProcedure<{ id: string }, { id: string }>;
    githubForkRepo: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        organization?: string | undefined;
        name?: string | undefined;
        defaultBranchOnly?: boolean | undefined;
      },
      { fullName: string; url: string }
    >;
    githubGenerateReleaseNotes: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        tag: string;
        target?: string | undefined;
        previousTag?: string | undefined;
      },
      { name: string; body: string }
    >;
    githubGist: ForgeQueryProcedure<
      { id: string },
      {
        owner: { login: string; avatarUrl: string } | null;
        starred: boolean;
        files: {
          filename: string;
          language: string | null;
          size: number;
          content: string;
          truncated: boolean;
        }[];
        commentsList: {
          id: number;
          body: string;
          author: { login: string; avatarUrl: string } | null;
          createdAt: string;
        }[];
        history: {
          version: string;
          committedAt: string;
          changeStatus: { additions: number; deletions: number; total: number };
        }[];
        id?: string;
        createdAt?: string;
        updatedAt?: string;
        description?: string | null;
        public?: boolean;
        url?: string;
      }
    >;
    githubGists: ForgeQueryProcedure<
      void | { filter?: 'own' | 'starred' | undefined } | undefined,
      {
        items: {
          id: string;
          description: string | null;
          public: boolean;
          owner: { login: string; avatarUrl: string } | null;
          files: { filename: string; language: string | null; size: number }[];
          comments: number;
          createdAt: string;
          updatedAt: string;
          url: string;
        }[];
      }
    >;
    githubGlobalSearch: ForgeQueryProcedure<
      {
        query: string;
        page?: number | undefined;
        perPage?: number | undefined;
        type?:
          | 'code'
          | 'orgs'
          | 'pulls'
          | 'repositories'
          | 'issues'
          | 'commits'
          | 'users'
          | 'discussions'
          | undefined;
        sort?:
          | 'created'
          | 'updated'
          | 'comments'
          | 'forks'
          | 'reactions'
          | 'stars'
          | 'best-match'
          | undefined;
        order?: 'asc' | 'desc' | undefined;
      },
      | {
          total: number;
          incomplete: boolean;
          items: {
            kind: 'code';
            id: string;
            title: string;
            subtitle: string;
            repoFullName: string;
            path: string;
            fragments: string[];
          }[];
        }
      | {
          total: number;
          incomplete: boolean;
          items: {
            kind: 'repository';
            id: string;
            title: string;
            subtitle: string;
            repoFullName: string;
            language: string | null;
            stars: number;
            forks: number;
            private: boolean;
            updatedAt: string;
          }[];
        }
      | {
          total: number;
          incomplete: boolean;
          items: {
            kind: 'pull' | 'issue';
            id: string;
            title: string;
            subtitle: string;
            repoFullName: string;
            number: number;
            state: string;
            draft: boolean;
            author: { login: string; avatarUrl: string } | null;
            labels: { name: string; color: string }[];
            comments: number;
            updatedAt: string;
          }[];
        }
      | {
          total: number;
          incomplete: boolean;
          items: {
            kind: 'user' | 'org';
            id: string;
            title: string;
            subtitle: string;
            login: string;
            avatarUrl: string;
          }[];
        }
      | {
          total: number;
          incomplete: boolean;
          items: {
            kind: 'commit';
            id: string;
            title: string;
            subtitle: string;
            repoFullName: string;
            sha: string;
            author: { login: string; avatarUrl: string } | null;
            authorName: string;
            date: string;
          }[];
        }
      | {
          total: number;
          incomplete: boolean;
          items: {
            kind: 'discussion';
            id: string;
            title: string;
            subtitle: string;
            repoFullName: string;
            number: number;
            author: { login: string; avatarUrl: string } | null;
            comments: number;
            updatedAt: string;
          }[];
        }
    >;
    githubGpgKeys: ForgeQueryProcedure<
      void,
      {
        id: number;
        name: string;
        createdAt: string;
        expiresAt: string | null;
        emails: { verified: boolean; email?: string }[];
        keyId: string;
        fingerprint: string;
        canSign: boolean;
        canEncryptComms: boolean;
        canEncryptStorage: boolean;
        canCertify: boolean;
        subkeys: number;
      }[]
    >;
    githubImportRepository: ForgeMutationProcedure<
      {
        sourceUrl: string;
        name: string;
        org?: string | undefined;
        private?: boolean | undefined;
        description?: string | undefined;
        sourceUsername?: string | undefined;
        sourcePassword?: string | undefined;
      },
      {
        fullName: string;
        url: string;
        sourceUrl: string;
        defaultBranch: string;
        refCount: number;
        packSizeKiB: number;
      }
    >;
    githubInsights: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        forks:
          | {
              owner: { login: string; avatarUrl: string } | null;
              fullName: string;
              stars?: number;
              defaultBranch?: string;
              pushedAt?: string | null;
            }[]
          | null;
        contributors:
          | {
              author: { login: string; avatarUrl: string } | null;
              totalCommits: number;
              additions: number;
              deletions: number;
            }[]
          | null;
        views: {
          count: number;
          points: { count: number; timestamp: string; uniques: number }[];
          uniques: number;
          peakTimestamp: string | null;
          peakCount: number;
        } | null;
        pulseUnavailable: string | null;
        contributorsUnavailable: string | null;
        commitActivity: {
          total: number;
          weeks: { total: number; days: number[]; weekStart: number }[];
          busiestWeekStart: number | null;
          busiestWeekTotal: number;
          lastWeekTotal: number;
          lastFourWeeksTotal: number;
          activeWeeks: number;
          averagePerActiveWeek: number;
        } | null;
        commitActivityUnavailable: string | null;
        codeFrequency: {
          weeks: { deletions: number; weekStart: number; additions: number }[];
          additions: number;
          deletions: number;
          net: number;
          peakWeekStart: number | null;
          peakChurn: number;
        } | null;
        codeFrequencyUnavailable: string | null;
        participationUnavailable: string | null;
        punchCardUnavailable: string | null;
        viewsUnavailable: string | null;
        clonesUnavailable: string | null;
        topPathsUnavailable: string | null;
        topReferrersUnavailable: string | null;
        forksUnavailable: string | null;
        pulse: {
          stars: number;
          forks: number;
          watchers: number;
          openIssues: number;
          sizeKb: number;
          createdAt: string;
          pushedAt: string;
          commitsLastWeek: number | null;
          commitsLastFourWeeks: number | null;
        } | null;
        participation: {
          weeks: { all: number; owner: number }[];
          totalAll: number;
          totalOwner: number;
          ownerSharePercent: number;
        } | null;
        punchCard: {
          total: number;
          byDay: number[];
          byHour: number[];
          busiestHour: number | null;
          busiestCommits: number;
          busiestDay?: string | null;
        } | null;
        clones: {
          count: number;
          points: { count: number; timestamp: string; uniques: number }[];
          uniques: number;
          peakTimestamp: string | null;
          peakCount: number;
        } | null;
        topPaths: { path: string; title: string; count: number; uniques: number }[] | null;
        topReferrers: { referrer: string; count: number; uniques: number }[] | null;
      }
    >;
    githubInteractionLimits: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        limit: 'existing_users' | 'contributors_only' | 'collaborators_only';
        origin: string;
        expiresAt: string;
      }
    >;
    githubIssue: ForgeQueryProcedure<
      { owner: string; repo: string; number: number },
      {
        number: number;
        createdAt: string;
        updatedAt: string;
        url: string;
        title: string;
        state: string;
        body: string;
        author: { login: string; avatarUrl: string } | null;
        labels: { name: string; color: string }[];
        comments: {
          id: number;
          createdAt: string;
          updatedAt: string;
          nodeId: string;
          url: string;
          body: string;
          author: { login: string; avatarUrl: string } | null;
          isMinimized: boolean;
          minimizedReason:
            | 'SPAM'
            | 'ABUSE'
            | 'OFF_TOPIC'
            | 'OUTDATED'
            | 'DUPLICATE'
            | 'RESOLVED'
            | null;
          viewerCanMinimize: boolean;
        }[];
        assignees: ({ login: string; avatarUrl: string } | null)[];
        milestone: string | null;
        locked: boolean;
        closedAt: string | null;
        stateReason: 'completed' | 'reopened' | 'not_planned' | 'duplicate' | null;
      }
    >;
    githubIssueDependencies: ForgeQueryProcedure<
      { owner: string; repo: string; number: number },
      {
        blockedBy: {
          number: number;
          title: string;
          state: string;
          url: string;
          repoFullName: string | null;
        }[];
        blocking: {
          number: number;
          title: string;
          state: string;
          url: string;
          repoFullName: string | null;
        }[];
      }
    >;
    githubIssueRelations: ForgeQueryProcedure<
      { owner: string; repo: string; number: number },
      {
        parent: {
          number: number;
          id: number;
          url: string;
          title: string;
          state: string;
          assignees: ({ login: string; avatarUrl: string } | null)[];
          repoFullName: string | null;
        } | null;
        subIssues: {
          number: number;
          id: number;
          url: string;
          title: string;
          state: string;
          assignees: ({ login: string; avatarUrl: string } | null)[];
          repoFullName: string | null;
        }[];
        issueTypes: {
          id: string;
          name: string;
          description: string | null;
          color: string | null;
          isEnabled: boolean;
        }[];
        progress: { total: number; closed: number; percent: number };
        issueType: {
          id: string;
          name: string;
          description: string | null;
          color: string | null;
        } | null;
        linkedBranches: { name: string; repoFullName: string }[];
        linkedPullRequests: {
          number: number;
          owner: string;
          url: string;
          title: string;
          state: string;
          repo: string;
          merged: boolean;
        }[];
      }
    >;
    githubIssues: ForgeQueryProcedure<
      {
        owner: string;
        repo: string;
        page?: number | undefined;
        perPage?: number | undefined;
        state?: 'all' | 'closed' | 'open' | undefined;
      },
      {
        items: {
          number: number;
          id: number;
          createdAt: string;
          updatedAt: string;
          url: string;
          title: string;
          state: string;
          author: { login: string; avatarUrl: string } | null;
          labels: { name: string; color: string }[];
          comments: number;
          assignees: ({ login: string; avatarUrl: string } | null)[];
        }[];
        hasMore: boolean;
      }
    >;
    githubJobAnnotations: ForgeQueryProcedure<
      { owner: string; repo: string; jobId: number },
      {
        path: string;
        startLine: number;
        endLine: number;
        level: string | null;
        title: string | null;
        message: string | null;
        details: string | null;
      }[]
    >;
    githubJobLogs: ForgeQueryProcedure<
      { owner: string; repo: string; jobId: number },
      { text: string; truncated: boolean; totalChars: number }
    >;
    githubLabels: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        items: {
          id: number;
          name: string;
          color: string;
          description: string | null;
          default: boolean;
        }[];
      }
    >;
    githubLinkProjectRepository: ForgeMutationProcedure<
      {
        projectId: string;
        repository: { owner: string; repo: string };
        linked?: boolean | undefined;
      },
      { linked: boolean }
    >;
    githubMarkAllNotificationsRead: ForgeMutationProcedure<void, { ok: boolean }>;
    githubMarkDiscussionAnswer: ForgeMutationProcedure<
      { commentId: string; unmark?: boolean | undefined },
      { ok: boolean }
    >;
    githubMarkNotificationDone: ForgeMutationProcedure<{ threadId: string }, { ok: boolean }>;
    githubMarkNotificationRead: ForgeMutationProcedure<{ threadId: string }, { ok: boolean }>;
    githubMarketplace: ForgeQueryProcedure<
      {
        page?: number | undefined;
        perPage?: number | undefined;
        category?: string | undefined;
        query?: string | undefined;
      },
      {
        query: string;
        note: string;
        total: number;
        items: {
          id: number;
          fullName: string;
          description: string | null;
          language: string | null;
          stars: number;
          forks: number;
          private: boolean;
          topics: string[];
          updatedAt: string;
          owner: { login: string; avatarUrl: string } | null;
        }[];
      }
    >;
    githubMergePullRequest: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        number: number;
        method?: 'merge' | 'squash' | 'rebase' | undefined;
        commitTitle?: string | undefined;
        commitMessage?: string | undefined;
      },
      { merged: boolean; sha: string; message: string }
    >;
    githubMilestones: ForgeQueryProcedure<
      { owner: string; repo: string; state?: 'all' | 'closed' | 'open' | undefined },
      {
        items: {
          number: number;
          title: string;
          description: string | null;
          state: string;
          openIssues: number;
          closedIssues: number;
          dueOn: string | null;
        }[];
      }
    >;
    githubMinimizeComment: ForgeMutationProcedure<
      {
        subjectId: string;
        classifier: 'SPAM' | 'ABUSE' | 'OFF_TOPIC' | 'OUTDATED' | 'DUPLICATE' | 'RESOLVED';
      },
      {
        isMinimized: boolean;
        minimizedReason:
          | 'SPAM'
          | 'ABUSE'
          | 'OFF_TOPIC'
          | 'OUTDATED'
          | 'DUPLICATE'
          | 'RESOLVED'
          | null;
        viewerCanMinimize: boolean;
      }
    >;
    githubNotifications: ForgeQueryProcedure<
      | void
      | {
          page?: number | undefined;
          perPage?: number | undefined;
          all?: boolean | undefined;
          participating?: boolean | undefined;
        }
      | undefined,
      {
        hasMore: boolean;
        items: {
          id: string;
          unread: boolean;
          reason: string;
          updatedAt: string;
          lastReadAt: string | null;
          subjectTitle: string;
          subjectType: string;
          subjectUrl: string;
          latestCommentUrl: string;
          repoFullName: string;
          repoPrivate: boolean;
        }[];
      }
    >;
    githubOrg: ForgeQueryProcedure<
      { org: string },
      {
        name: string | null;
        createdAt: string;
        description: string | null;
        login: string;
        avatarUrl: string;
        url: string;
        location: string | null;
        repos: {
          name: string;
          description: string | null;
          private: boolean;
          fullName: string;
          updatedAt?: string | null;
          language?: string | null;
          stars?: number;
        }[];
        followers: number;
        publicRepos: number;
        blog: string | null;
        privateRepos: number | null;
        following: number;
        teams: {
          id: number;
          slug: string;
          name: string;
          description: string | null;
          privacy: string | null;
          parentSlug: string | null;
          membersCount: number | null;
          reposCount: number | null;
        }[];
        members: { login: string; avatarUrl: string; role: string | null }[];
        outsideCollaborators: ({ login: string; avatarUrl: string } | null)[];
        invitations: {
          id: number;
          email: string | null;
          role: string;
          createdAt: string;
          login: string | null;
        }[];
      }
    >;
    githubOrgAuditLog: ForgeQueryProcedure<
      {
        org: string;
        actor?: string | undefined;
        action?: string | undefined;
        repo?: string | undefined;
        text?: string | undefined;
        include?: 'all' | 'git' | 'web' | undefined;
        order?: 'asc' | 'desc' | undefined;
        perPage?: number | undefined;
      },
      {
        items: { createdAt: string; action: string; repo: string; actor: string; detail: string }[];
        phrase: string;
      }
    >;
    githubOrgMemberRole: ForgeMutationProcedure<
      { org: string; username: string; role: 'member' | 'admin' },
      { state: 'pending' | 'active'; role: 'member' | 'admin' | 'billing_manager' }
    >;
    githubOrgSettings: ForgeQueryProcedure<
      { org: string },
      {
        actions: {
          allowedActions: OrgAllowedActions | null;
          shaPinningRequired: boolean;
          enabledRepositories: OrgActionsEnabled;
        } | null;
        login: string;
        allowedActions: {
          githubOwnedAllowed: boolean;
          verifiedAllowed: boolean;
          patternsAllowed: string[];
        } | null;
        actionsError: string | null;
        samlError: string | null;
        profile: {
          name: string;
          description: string;
          company: string;
          blog: string;
          location: string;
          email: string;
          twitterUsername: string;
          billingEmail: string | null;
          plan: string | null;
          twoFactorRequired: boolean | null;
        };
        privileges: Record<string, OrgPrivilegeValue>;
        viewerRole: 'member' | 'admin' | 'billing_manager' | null;
        viewerState: 'pending' | 'active' | null;
        workflowPermissions: {
          defaultWorkflowPermissions: 'read' | 'write';
          canApprovePullRequestReviews: boolean;
        } | null;
        saml: {
          issuer: string;
          summary: string;
          configured: boolean;
          ssoUrl: string;
          digestMethod: string;
          signatureMethod: string;
          externalIdentities: number;
        } | null;
      }
    >;
    githubOrgs: ForgeQueryProcedure<
      void | Record<string, never> | undefined,
      {
        items: {
          login: string;
          avatarUrl: string;
          description: string | null;
          role: string | null;
        }[];
      }
    >;
    githubPackageVersions: ForgeQueryProcedure<
      {
        owner: string;
        packageType: 'container' | 'rubygems' | 'npm' | 'maven' | 'nuget' | 'docker';
        packageName: string;
        state?: 'deleted' | 'active' | undefined;
      },
      {
        ownerKind: 'user' | 'org';
        items: {
          id: number;
          name: string;
          createdAt: string;
          updatedAt: string;
          htmlUrl: string | null;
          metadata: {
            package_type: 'container' | 'rubygems' | 'npm' | 'maven' | 'nuget' | 'docker';
            container?: { tags: string[] };
            docker?: { tag?: string[] };
          } | null;
        }[];
      }
    >;
    githubPackages: ForgeQueryProcedure<
      {
        owner: string;
        repo?: string | undefined;
        packageType?: 'container' | 'rubygems' | 'npm' | 'maven' | 'nuget' | 'docker' | undefined;
        repositoryOnly?: boolean | undefined;
      },
      {
        ownerKind: 'user' | 'org';
        items: {
          id: number;
          name: string;
          packageType: string;
          visibility: string;
          htmlUrl: string | null;
          createdAt: string | null;
          updatedAt: string | null;
          owner: { login: string; avatarUrl: string } | null;
          repository: string | null;
        }[];
        summary: {
          total: number;
          byType: Record<string, number>;
          publicCount: number;
          privateCount: number;
        };
        totalForOwner: number;
      }
    >;
    githubPages: ForgeQueryProcedure<
      { owner: string; repo: string },
      | {
          site: {
            public: boolean;
            status: 'built' | 'building' | 'errored' | null;
            cname: string | null;
            buildType: 'workflow' | 'legacy' | null;
            sourceBranch: string | null;
            sourcePath: string | null;
            custom404: boolean;
            url?: string;
            httpsEnforced?: boolean;
          };
        }
      | { site: null }
    >;
    githubPendingDeployments: ForgeQueryProcedure<
      { owner: string; repo: string; runId: number },
      {
        items: {
          reviewers: {
            user: { login: string; avatarUrl: string } | null;
            type?: 'Team' | 'User';
          }[];
          waitTimer: number;
          waitTimerStartedAt: string | null;
          currentUserCanApprove: boolean;
          environmentId?: number;
          environmentName?: string;
        }[];
      }
    >;
    githubPingWebhook: ForgeMutationProcedure<
      { owner: string; repo: string; hookId: number },
      { pinged: boolean }
    >;
    githubPinnedItems: ForgeQueryProcedure<
      { login: string; org?: boolean | undefined },
      {
        changeSupportedViaApi: false;
        note: string;
        viewerCanChange: boolean;
        remaining: number;
        pinned: {
          id: string;
          kind: 'gist' | 'repository';
          label: string;
          description: string | null;
          stars: number | null;
          private: boolean;
        }[];
        pinnable: {
          id: string;
          kind: 'gist' | 'repository';
          label: string;
          description: string | null;
          stars: number | null;
          private: boolean;
        }[];
      }
    >;
    githubPrProjects: ForgeQueryProcedure<
      { owner: string; repo: string; number: number },
      {
        pullRequestId: string;
        linked: {
          id: string;
          title: string;
          number: number;
          url: string;
          closed: boolean;
          itemId: string;
        }[];
        available: {
          linked: boolean;
          id: string;
          title: string;
          number: number;
          url: string;
          closed: boolean;
        }[];
      }
    >;
    githubPrSetFileViewed: ForgeMutationProcedure<
      { owner: string; repo: string; number: number; path: string; viewed: boolean },
      { path: string; viewed: boolean }
    >;
    githubPrSetProject: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        number: number;
        projectId: string;
        linked: boolean;
        itemId?: string | undefined;
      },
      { linked: boolean; itemId: string } | { linked: boolean; itemId: null }
    >;
    githubPrViewedFiles: ForgeQueryProcedure<
      { owner: string; repo: string; number: number },
      { pullRequestId: string; totalCount: number; states: Record<string, string> }
    >;
    githubProfile: ForgeQueryProcedure<
      void | { login?: string | undefined } | undefined,
      {
        login: string;
        name: string | null;
        avatarUrl: string;
        url: string;
        bio: string | null;
        company: string | null;
        location: string | null;
        blog: string | null;
        twitter: string | null;
        type: string;
        publicRepos: number;
        publicGists: number;
        followers: number;
        following: number;
        createdAt: string;
        isViewer: boolean;
        viewerIsFollowing: boolean;
        pinned: {
          fullName: string;
          description: string | null;
          stars: number;
          forks: number;
          private: boolean;
          language: string | null;
        }[];
        contributions: { total: number; weeks: number[] } | null;
      }
    >;
    githubProject: ForgeQueryProcedure<
      { projectId: string; archived?: boolean | undefined },
      {
        items: {
          id: string;
          content: {
            number: number | null;
            kind: 'draft' | 'pull' | 'issue' | 'redacted';
            url: string;
            title: string;
            state: string;
            body: string;
            repo: string | null;
            labels: { name: string; color: string }[];
            assignees: { login: string; avatarUrl: string }[];
            contentId: string | null;
          };
          type: string;
          isArchived: boolean;
          fieldValues: {
            number: number | null;
            date: string | null;
            dataType: string;
            text: string | null;
            fieldName: string;
            iterationId: string | null;
            display: string;
            fieldId: string;
            optionId: string | null;
          }[];
        }[];
        project: {
          readme: string;
          viewerCanUpdate: boolean;
          id: string;
          number: number;
          title: string;
          shortDescription: string;
          closed: boolean;
          public: boolean;
          template: boolean;
          url: string;
          ownerLogin: string;
          ownerType: string;
          updatedAt: string;
          itemCount: number;
        };
        fields: {
          id: string;
          name: string;
          dataType: string;
          options: { id: string; name: string; description: string; color: string }[];
          iterations: { duration: number; id: string; title: string; startDate: string }[];
        }[];
        repositories: { nameWithOwner: string; url: string }[];
        workflows: { id: string; name: string; number: number; enabled: boolean }[];
        itemTotal: number;
        views: {
          id: string;
          name: string;
          number: number;
          layout: string;
          filter: string;
          fieldIds: string[];
          groupByFieldIds: string[];
          verticalGroupByFieldIds: string[];
          sortBy: { direction: string; fieldId: string }[];
        }[];
        statusUpdates: {
          body: string;
          id: string;
          status: string | null;
          startDate: string | null;
          targetDate: string | null;
          createdAt: string;
          creator: { login: string; avatarUrl: string } | null;
        }[];
      }
    >;
    githubProjects: ForgeQueryProcedure<
      {
        scope?: 'owner' | 'repo' | 'viewer' | undefined;
        owner?: string | undefined;
        repo?: string | undefined;
        query?: string | undefined;
        state?: 'OPEN' | 'CLOSED' | 'ALL' | undefined;
      },
      {
        error: { kind: GithubProjectsErrorKind; message: string } | null;
        totalCount: number;
        projects: {
          number: number;
          id: string;
          updatedAt: string;
          public: boolean;
          url: string;
          title: string;
          closed: boolean;
          ownerLogin: string;
          shortDescription: string;
          template: boolean;
          ownerType: string;
          itemCount: number;
        }[];
      }
    >;
    githubPullRequest: ForgeQueryProcedure<
      { owner: string; repo: string; number: number },
      {
        number: number;
        createdAt: string;
        updatedAt: string;
        url: string;
        title: string;
        state: 'closed' | 'open';
        body: string;
        author: { login: string; avatarUrl: string } | null;
        checks: {
          id: number;
          name: string;
          status: 'pending' | 'in_progress' | 'queued' | 'completed' | 'requested' | 'waiting';
          url: string | null;
          completedAt: string | null;
          conclusion:
            | 'action_required'
            | 'cancelled'
            | 'failure'
            | 'neutral'
            | 'skipped'
            | 'success'
            | 'timed_out'
            | null;
          startedAt: string | null;
        }[];
        labels: { name: string; color: string }[];
        comments: {
          id: number;
          createdAt: string;
          nodeId: string;
          url: string;
          body: string;
          author: { login: string; avatarUrl: string } | null;
          isMinimized: boolean;
          minimizedReason:
            | 'SPAM'
            | 'ABUSE'
            | 'OFF_TOPIC'
            | 'OUTDATED'
            | 'DUPLICATE'
            | 'RESOLVED'
            | null;
          viewerCanMinimize: boolean;
        }[];
        assignees: ({ login: string; avatarUrl: string } | null)[];
        draft: boolean;
        milestone: string | null;
        locked: boolean;
        files: {
          filename: string;
          status: 'modified' | 'added' | 'removed' | 'renamed' | 'copied' | 'changed' | 'unchanged';
          additions: number;
          deletions: number;
          patch: string | null;
        }[];
        merged: boolean;
        mergeable: boolean | null;
        mergeableState: string;
        headRef: string;
        headSha: string;
        baseRef: string;
        additions: number;
        deletions: number;
        changedFiles: number;
        commits: number;
        mergedAt: string | null;
        requestedReviewers: ({ login: string; avatarUrl: string } | null)[];
        reviews: {
          id: number;
          state: string;
          body: string;
          author: { login: string; avatarUrl: string } | null;
          submittedAt: string | null;
        }[];
      }
    >;
    githubPullRequestReadiness: ForgeQueryProcedure<
      { owner: string; repo: string; number: number },
      {
        state: 'closed' | 'open';
        draft: boolean;
        merged: boolean;
        mergeable: boolean | null;
        mergeableState: string;
        headRef: string;
        headSha: string;
        baseRef: string;
        reviews: {
          requestedReviewers: string[];
          requestedTeams: string[];
          approvals: string[];
          changesRequested: string[];
          latestByAuthor: Record<string, string>;
          requiredApprovals: number | null;
          approvalsMet: boolean | null;
          requireCodeOwnerReviews: boolean | null;
          codeOwnersAwaitingApproval: string[];
        };
        reviewDecision: string | null;
        aheadBy: number | null;
        behindBy: number | null;
        guidance: {
          state: MergeState;
          label: string;
          guidance: string;
          canMerge: boolean;
          canUpdateBranch: boolean;
        };
        linkedIssues: {
          owner: string;
          repo: string;
          number: number;
          title: string | null;
          state: string | null;
        }[];
        rebaseable: boolean | null;
        autoMerge: { enabledAt: string; mergeMethod: string; enabledBy: string | null } | null;
        mergeQueue: {
          position: number;
          state: string;
          estimatedTimeToMerge: number | null;
          enqueuedAt: string;
        } | null;
        codeowners: {
          path: string | null;
          files: { path: string; pattern: string | null; owners: string[] }[];
          owners: string[];
          unownedCount: number;
        };
        protection: {
          requiredStatusChecks: string[];
          strictStatusChecks: boolean | null;
          enforceAdmins: boolean | null;
          dismissStaleReviews: boolean | null;
          requireLastPushApproval: boolean | null;
        } | null;
      }
    >;
    githubPullRequests: ForgeQueryProcedure<
      {
        owner: string;
        repo: string;
        page?: number | undefined;
        perPage?: number | undefined;
        state?: 'all' | 'closed' | 'open' | undefined;
      },
      {
        items: {
          number: number;
          id: number;
          createdAt: string;
          updatedAt: string;
          url: string;
          title: string;
          state: string;
          author: { login: string; avatarUrl: string } | null;
          labels: { name: string; color: string }[];
          draft: boolean;
          headRef: string;
          baseRef: string;
          mergedAt: string | null;
        }[];
        hasMore: boolean;
      }
    >;
    githubRateLimit: ForgeQueryProcedure<
      void,
      {
        core: { limit: number; remaining: number; used: number; resetAt: string };
        search: { limit: number; remaining: number; used: number; resetAt: string };
        graphql: { limit: number; remaining: number; used: number; resetAt: string };
      }
    >;
    githubReactCommitComment: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        commentId: number;
        reaction: '+1' | '-1' | 'laugh' | 'confused' | 'heart' | 'hooray' | 'rocket' | 'eyes';
      },
      {
        id: number;
        content: '+1' | '-1' | 'laugh' | 'confused' | 'heart' | 'hooray' | 'rocket' | 'eyes';
      }
    >;
    githubReactions: ForgeQueryProcedure<
      { owner: string; repo: string; number: number; commentId?: number | undefined },
      {
        items: { id: number; content: string; user: { login: string; avatarUrl: string } | null }[];
      }
    >;
    githubRedeliverWebhook: ForgeMutationProcedure<
      { owner: string; repo: string; hookId: number; deliveryId: number },
      { redelivered: boolean }
    >;
    githubReleases: ForgeQueryProcedure<
      { owner: string; repo: string; page?: number | undefined; perPage?: number | undefined },
      {
        hasMore: boolean;
        items: {
          id: number;
          tag: string;
          name: string | null;
          body: string;
          draft: boolean;
          prerelease: boolean;
          author: { login: string; avatarUrl: string } | null;
          createdAt: string;
          publishedAt: string | null;
          url: string;
          assets: {
            id: number;
            name: string;
            size: number;
            downloads: number;
            downloadUrl: string;
          }[];
        }[];
      }
    >;
    githubRemoveCollaborator: ForgeMutationProcedure<
      { owner: string; repo: string; username: string },
      { removed: boolean }
    >;
    githubRemoveOrgMember: ForgeMutationProcedure<
      { org: string; username: string },
      { ok: boolean }
    >;
    githubRemoveSubIssue: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        number: number;
        subOwner: string;
        subRepo: string;
        subNumber: number;
      },
      { removed: number }
    >;
    githubRemoveTeamMember: ForgeMutationProcedure<
      { org: string; teamSlug: string; username: string },
      { ok: boolean }
    >;
    githubRemoveTeamRepo: ForgeMutationProcedure<
      { org: string; teamSlug: string; owner: string; repo: string },
      { ok: boolean }
    >;
    githubRenameBranch: ForgeMutationProcedure<
      { owner: string; repo: string; branch: string; newName: string },
      { name: string; sha: string; protected: boolean }
    >;
    githubRenameFile: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        path: string;
        newPath: string;
        message: string;
        branch?: string | undefined;
      },
      { commitSha: string | null; path: string; previousPath: string }
    >;
    githubReplyReviewComment: ForgeMutationProcedure<
      { owner: string; repo: string; number: number; commentId: number; body: string },
      {
        id: number;
        createdAt: string;
        body: string;
        author: { login: string; avatarUrl: string } | null;
      }
    >;
    githubRepo: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        id: number;
        name: string;
        createdAt: string;
        description: string | null;
        owner: string;
        url: string;
        language: string | null;
        homepage: string | null;
        private: boolean;
        forks: number;
        watchers: number;
        stars: number;
        fork: boolean;
        defaultBranch: string;
        fullName: string;
        ownerAvatarUrl: string;
        archived: boolean;
        openIssues: number;
        sizeKb: number;
        cloneUrl: string;
        sshUrl: string;
        pushedAt: string;
        readme: string | null;
        topics: string[];
        license: string | null;
      }
    >;
    githubRepoArchive: ForgeMutationProcedure<
      { owner: string; repo: string; ref?: string | undefined; format?: 'zip' | 'tar' | undefined },
      { filename: string; contentBase64: string }
    >;
    githubRepoContents: ForgeQueryProcedure<
      { owner: string; repo: string; path?: string | undefined; ref?: string | undefined },
      | {
          kind: 'directory';
          entries: {
            name: string;
            path: string;
            type: 'file' | 'dir' | 'submodule' | 'symlink';
            size: number;
            sha: string;
          }[];
          name?: never;
          path?: never;
          size?: never;
          sha?: never;
          binary?: never;
          truncated?: never;
          text?: never;
          downloadUrl?: never;
        }
      | {
          kind: 'file';
          name: string;
          path: string;
          size: number;
          sha: string;
          binary: boolean;
          truncated: boolean;
          text: string | null;
          downloadUrl: string | null;
          entries?: never;
        }
    >;
    githubRepoHome: ForgeQueryProcedure<
      { owner: string; repo: string; ref?: string | undefined },
      {
        deployments: {
          id: number;
          createdAt: string;
          ref: string;
          description: string | null;
          sha: string;
          environment: string;
          creator: { login: string; avatarUrl: string } | null;
        }[];
        languages: { name: string; bytes: number; percent: number }[];
        contributors: {
          user: { login: string; avatarUrl: string } | null;
          contributions: number;
        }[];
        latestCommit: {
          sha: string;
          message: string;
          author: { login: string; avatarUrl: string } | null;
          authorName: string | null;
          date: string | null;
          verified: boolean;
        } | null;
        community: {
          healthPercentage: number;
          description: boolean;
          documentation: boolean;
          files: {
            codeOfConduct: boolean;
            contributing: boolean;
            issueTemplate: boolean;
            pullRequestTemplate: boolean;
            license: boolean;
            readme: boolean;
          };
        } | null;
        environments: {
          id: number;
          name: string;
          createdAt: string;
          updatedAt: string;
          url: string;
          protectionRules: string[];
        }[];
        latestRelease: {
          tagName: string;
          name: string | null;
          publishedAt: string | null;
          prerelease: boolean;
        } | null;
      }
    >;
    githubRepoSettings: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        name: string;
        description: string | null;
        homepage: string | null;
        private: boolean;
        defaultBranch: string;
        fullName: string;
        archived: boolean;
        permissions: {
          admin: boolean;
          maintain?: boolean;
          push: boolean;
          triage?: boolean;
          pull: boolean;
        } | null;
        hasIssues: boolean;
        hasProjects: boolean;
        hasWiki: boolean;
        isTemplate: boolean;
        hasDiscussions: boolean;
        allowSquashMerge: boolean;
        allowMergeCommit: boolean;
        allowRebaseMerge: boolean;
        allowAutoMerge: boolean;
        deleteBranchOnMerge: boolean;
        allowForking: boolean;
        webCommitSignoffRequired: boolean;
        squashMergeCommitTitle: 'PR_TITLE' | 'COMMIT_OR_PR_TITLE' | null;
        squashMergeCommitMessage: 'PR_BODY' | 'COMMIT_MESSAGES' | 'BLANK' | null;
        mergeCommitTitle: 'PR_TITLE' | 'MERGE_MESSAGE' | null;
        mergeCommitMessage: 'PR_TITLE' | 'PR_BODY' | 'BLANK' | null;
        hasDownloads?: boolean;
      }
    >;
    githubRepoSocial: ForgeQueryProcedure<
      { owner: string; repo: string },
      { starred: boolean; watching: boolean; ignored: boolean }
    >;
    githubRepoSubscription: ForgeQueryProcedure<
      { owner: string; repo: string },
      { subscribed: boolean; ignored: boolean; reason: string | null }
    >;
    githubRepos: ForgeQueryProcedure<
      | void
      | {
          sort?: 'created' | 'updated' | 'pushed' | 'full_name' | undefined;
          direction?: 'asc' | 'desc' | undefined;
          visibility?: 'all' | 'public' | 'private' | undefined;
          affiliation?: string | undefined;
        }
      | undefined,
      {
        items: {
          id: number;
          name: string;
          createdAt: string | null;
          updatedAt: string | null;
          description: string | null;
          owner: string;
          url: string;
          language: string | null;
          private: boolean;
          forks: number;
          watchers: number;
          stars: number;
          fork: boolean;
          defaultBranch: string;
          fullName: string;
          ownerAvatarUrl: string;
          archived: boolean;
          openIssues: number;
          cloneUrl: string;
          sshUrl: string;
          pushedAt: string | null;
          topics: string[];
          isTemplate: boolean;
        }[];
        total: number;
      }
    >;
    githubRequestAdvisoryCve: ForgeMutationProcedure<
      { owner: string; repo: string; ghsaId: string },
      { requested: boolean }
    >;
    githubRequestCopilotReview: ForgeMutationProcedure<
      { owner: string; repo: string; number: number },
      { requestedReviewers: string[] }
    >;
    githubRequestPagesBuild: ForgeMutationProcedure<
      { owner: string; repo: string },
      { status: string }
    >;
    githubRequestReviewers: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        number: number;
        reviewers?: string[] | undefined;
        teamReviewers?: string[] | undefined;
      },
      {
        requestedReviewers: ({ login: string; avatarUrl: string } | null)[];
        requestedTeams: { slug: string; name: string }[];
      }
    >;
    githubRerunCheck: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        checkRunId: number;
        scope?: 'workflow' | 'check' | 'failed-jobs' | undefined;
      },
      { scope: 'check'; runId: null } | { scope: 'workflow' | 'failed-jobs'; runId: number }
    >;
    githubRerunWorkflowRun: ForgeMutationProcedure<
      { owner: string; repo: string; runId: number; failedOnly?: boolean | undefined },
      { ok: boolean }
    >;
    githubResolveReviewThread: ForgeMutationProcedure<{ threadId: string }, { ok: boolean }>;
    githubRestorePackage: ForgeMutationProcedure<
      {
        owner: string;
        packageType: 'container' | 'rubygems' | 'npm' | 'maven' | 'nuget' | 'docker';
        packageName: string;
      },
      { restored: string }
    >;
    githubRestorePackageVersion: ForgeMutationProcedure<
      {
        owner: string;
        packageType: 'container' | 'rubygems' | 'npm' | 'maven' | 'nuget' | 'docker';
        packageName: string;
        versionId: number;
      },
      { restoredVersionId: number }
    >;
    githubRevertCommit: ForgeMutationProcedure<
      { owner: string; repo: string; sha: string; baseBranch?: string | undefined },
      {
        kind: CommitOpKind;
        branch: string;
        baseBranch: string;
        commitSha: string;
        pullNumber: number;
        pullTitle: string;
      }
    >;
    githubReviewBypassRequest: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        number: number;
        decision: 'approve' | 'reject';
        message: string;
      },
      { reviewed: boolean; decision: 'approve' | 'reject' }
    >;
    githubReviewCommentReaction: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        commentId: number;
        content: '+1' | '-1' | 'laugh' | 'confused' | 'heart' | 'hooray' | 'rocket' | 'eyes';
        add: boolean;
      },
      { ok: boolean; added: boolean; removed: boolean }
    >;
    githubReviewComments: ForgeQueryProcedure<
      { owner: string; repo: string; number: number },
      {
        items: {
          id: number;
          createdAt: string;
          updatedAt: string;
          nodeId: string;
          url: string;
          path: string;
          body: string;
          author: { login: string; avatarUrl: string } | null;
          line: number | null;
          reactions: {
            content: '+1' | '-1' | 'laugh' | 'confused' | 'heart' | 'hooray' | 'rocket' | 'eyes';
            emoji: string;
            count: number;
          }[];
          threadId: string | null;
          isMinimized: boolean;
          minimizedReason:
            | 'SPAM'
            | 'ABUSE'
            | 'OFF_TOPIC'
            | 'OUTDATED'
            | 'DUPLICATE'
            | 'RESOLVED'
            | null;
          viewerCanMinimize: boolean;
          side: 'LEFT' | 'RIGHT' | null;
          startLine: number | null;
          inReplyToId: number | null;
          isResolved: boolean | null;
          isOutdated: boolean | null;
          suggestion: string | null;
        }[];
        viewerLogin: string | null;
      }
    >;
    githubReviewPendingDeployments: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        runId: number;
        environmentIds: number[];
        state: 'rejected' | 'approved';
        comment?: string | undefined;
      },
      { reviewed: boolean }
    >;
    githubRulesets: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        items: {
          id: number;
          name: string;
          enforcement: 'disabled' | 'active' | 'evaluate';
          target?: 'push' | 'tag' | 'branch' | 'repository';
          sourceType?: 'Repository' | 'Organization' | 'Enterprise';
        }[];
      }
    >;
    githubRunArtifacts: ForgeQueryProcedure<
      {
        owner: string;
        repo: string;
        runId: number;
        page?: number | undefined;
        perPage?: number | undefined;
      },
      {
        total: number;
        items: {
          id: number;
          name: string;
          size: number;
          expired: boolean;
          createdAt: string | null;
          expiresAt: string | null;
        }[];
      }
    >;
    githubRunners: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        total: number;
        items: {
          id: number;
          name: string;
          os: string;
          status: string;
          busy: boolean;
          labels: string[];
        }[];
      }
    >;
    githubSaveDependabotConfig: ForgeMutationProcedure<
      { owner: string; repo: string; content: string; sha?: string | undefined },
      { path: string; commitSha: string | null; blobSha: string | null }
    >;
    githubSaveSecurityPolicy: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        content: string;
        path?: 'SECURITY.md' | '.github/SECURITY.md' | 'docs/SECURITY.md' | undefined;
        sha?: string | undefined;
      },
      { path: string; commitSha: string | null; blobSha: string | null }
    >;
    githubSaveWorkflowFile: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        path: string;
        yaml: string;
        message: string;
        branch?: string | undefined;
        sha?: string | undefined;
      },
      {
        blobSha: string | null;
        path: string;
        summary: { name: string | null; jobs: string[]; triggers: string[] };
        commitSha: string | null;
      }
    >;
    githubSecurityAlerts: ForgeQueryProcedure<
      {
        owner: string;
        repo: string;
        kind: 'dependabot' | 'code-scanning' | 'secret-scanning';
        state?: 'fixed' | 'open' | 'dismissed' | 'resolved' | 'auto_dismissed' | undefined;
      },
      { items: ForgeSecurityAlertItem[]; unavailable: string | null }
    >;
    githubSecurityPolicy: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        policy: { path: string; content: string; sha: string } | null;
        privateReporting: boolean | null;
        privateReportingUnavailable: string | null;
      }
    >;
    githubSessions: ForgeQueryProcedure<
      void,
      { apiAvailable: boolean; hostname: string; sessionsUrl: string; securityLogUrl: string }
    >;
    githubSetActionsPermissions: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        enabled: boolean;
        allowedActions?: 'all' | 'local_only' | 'selected' | undefined;
        shaPinningRequired?: boolean | undefined;
      },
      { updated: boolean }
    >;
    githubSetActionsSecret: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        name: string;
        value: string;
        scope?: 'repo' | 'org' | 'environment' | undefined;
        environment?: string | undefined;
        visibility?: 'all' | 'private' | 'selected' | undefined;
      },
      { name: string; scope: 'repo' | 'org' | 'environment' }
    >;
    githubSetActionsVariable: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        name: string;
        value: string;
        scope?: 'repo' | 'org' | 'environment' | undefined;
        environment?: string | undefined;
        visibility?: 'all' | 'private' | 'selected' | undefined;
        create?: boolean | undefined;
      },
      { name: string; scope: 'repo' | 'org' | 'environment' }
    >;
    githubSetAssignees: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        number: number;
        add?: string[] | undefined;
        remove?: string[] | undefined;
      },
      { assignees: ({ login: string; avatarUrl: string } | null)[] }
    >;
    githubSetCodespaceSecret: ForgeMutationProcedure<
      { name: string; value: string },
      { name: string }
    >;
    githubSetDiscussionLabels: ForgeMutationProcedure<
      { discussionId: string; currentLabelIds: string[]; labelIds: string[] },
      { ok: boolean; added: number; removed: number }
    >;
    githubSetFollowing: ForgeMutationProcedure<
      { login: string; follow: boolean },
      { login: string; following: boolean }
    >;
    githubSetInteractionLimits: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        limit: 'existing_users' | 'contributors_only' | 'collaborators_only' | 'no_limit';
        expiry?: 'one_day' | 'three_days' | 'one_week' | 'one_month' | 'six_months' | undefined;
      },
      | { limit: null; expiresAt?: never }
      | { limit: 'existing_users' | 'contributors_only' | 'collaborators_only'; expiresAt: string }
    >;
    githubSetIssuePinned: ForgeMutationProcedure<
      { owner: string; repo: string; number: number; pinned: boolean },
      { pinned: boolean }
    >;
    githubSetIssueType: ForgeMutationProcedure<
      { owner: string; repo: string; number: number; issueTypeId: string | null },
      { issueType: { id: string; name: string; color: string | null } | null }
    >;
    githubSetOrgActionsPermissions: ForgeMutationProcedure<
      {
        org: string;
        enabledRepositories: 'all' | 'none' | 'selected';
        allowedActions?: 'all' | 'local_only' | 'selected' | undefined;
        shaPinningRequired?: boolean | undefined;
      },
      { updated: boolean }
    >;
    githubSetOrgAllowedActions: ForgeMutationProcedure<
      {
        org: string;
        githubOwnedAllowed: boolean;
        verifiedAllowed: boolean;
        patternsText?: string | undefined;
      },
      { patterns: number }
    >;
    githubSetOrgWorkflowPermissions: ForgeMutationProcedure<
      {
        org: string;
        defaultWorkflowPermissions: 'read' | 'write';
        canApprovePullRequestReviews: boolean;
      },
      { updated: boolean }
    >;
    githubSetPrimaryEmailVisibility: ForgeMutationProcedure<
      { private: boolean },
      { email: string; primary: boolean; visibility: string | null }[]
    >;
    githubSetPrivateVulnerabilityReporting: ForgeMutationProcedure<
      { owner: string; repo: string; enabled: boolean },
      { enabled: boolean }
    >;
    githubSetProjectItemField: ForgeMutationProcedure<
      {
        projectId: string;
        itemId: string;
        fieldId: string;
        value: {
          text?: string | undefined;
          number?: number | undefined;
          date?: string | undefined;
          singleSelectOptionId?: string | undefined;
          iterationId?: string | undefined;
        } | null;
      },
      { updated: boolean }
    >;
    githubSetPullDraft: ForgeMutationProcedure<
      { owner: string; repo: string; number: number; draft: boolean },
      { draft: boolean }
    >;
    githubSetPullHeadBranch: ForgeMutationProcedure<
      { owner: string; repo: string; number: number; deleteBranch: boolean },
      { deleted: boolean; restored: boolean; branch: string }
    >;
    githubSetPullRequestAutoMerge: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        number: number;
        enabled: boolean;
        mergeMethod?: 'MERGE' | 'SQUASH' | 'REBASE' | undefined;
      },
      { enabled: boolean; mergeMethod: string | null; enabledAt: string | null }
    >;
    githubSetPullRequestMergeQueue: ForgeMutationProcedure<
      { owner: string; repo: string; number: number; enqueued: boolean },
      { enqueued: boolean; position: number | null; state: string | null }
    >;
    githubSetReaction: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        number: number;
        content: '+1' | '-1' | 'laugh' | 'confused' | 'heart' | 'hooray' | 'rocket' | 'eyes';
        add: boolean;
        commentId?: number | undefined;
        reactionId?: number | undefined;
      },
      | {
          reaction: {
            id: number;
            content: string;
            user: { login: string; avatarUrl: string } | null;
          };
          added: boolean;
        }
      | { reaction: null; added: boolean }
    >;
    githubSetRepoSubscription: ForgeMutationProcedure<
      { owner: string; repo: string; subscribed: boolean; ignored: boolean },
      { subscribed: boolean; ignored: boolean }
    >;
    githubSetStarred: ForgeMutationProcedure<
      { owner: string; repo: string; starred: boolean },
      { starred: boolean }
    >;
    githubSetTeamRepo: ForgeMutationProcedure<
      {
        org: string;
        teamSlug: string;
        owner: string;
        repo: string;
        permission: 'push' | 'admin' | 'triage' | 'pull' | 'maintain';
      },
      { ok: boolean }
    >;
    githubSetThreadLabels: ForgeMutationProcedure<
      { owner: string; repo: string; number: number; labels: string[] },
      {
        labels: {
          id: number;
          name: string;
          color: string;
          description: string | null;
          default: boolean;
        }[];
      }
    >;
    githubSetThreadLocked: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        number: number;
        locked: boolean;
        lockReason?: 'resolved' | 'off-topic' | 'too heated' | 'spam' | undefined;
      },
      { locked: boolean }
    >;
    githubSetThreadMilestone: ForgeMutationProcedure<
      { owner: string; repo: string; number: number; milestoneNumber: number | null },
      {
        milestone: {
          number: number;
          title: string;
          description: string | null;
          state: string;
          openIssues: number;
          closedIssues: number;
          dueOn: string | null;
        } | null;
      }
    >;
    githubSetWatching: ForgeMutationProcedure<
      { owner: string; repo: string; watching: boolean },
      { watching: boolean }
    >;
    githubSetWorkflowPermissions: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        defaultWorkflowPermissions: 'read' | 'write';
        canApprovePullRequestReviews: boolean;
      },
      { updated: boolean }
    >;
    githubSetWorkflowState: ForgeMutationProcedure<
      { owner: string; repo: string; workflowId: string | number; enabled: boolean },
      { ok: boolean; enabled: boolean }
    >;
    githubSocialAccounts: ForgeQueryProcedure<void, { provider: string; url: string }[]>;
    githubSocialPreview: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        image: { contentType: string; dataBase64: string } | null;
        url: string;
        note: string;
        usesCustomImage: boolean | null;
        uploadSupportedViaApi: false;
        settingsUrl: string;
        uploadPlan: {
          reason: string;
          uploadSupportedViaApi: false;
          settingsUrl: string;
          steps: string[];
          validation: { ok: boolean; errors: string[]; warnings: string[] } | null;
        };
      }
    >;
    githubSponsors: ForgeQueryProcedure<
      void,
      {
        login: string;
        hasSponsorsListing: boolean;
        sponsorsTotal: number;
        sponsors: ({ login: string; avatarUrl: string } | null)[];
        sponsoringTotal: number;
        sponsoring: {
          login: string;
          avatarUrl: string;
          tierName: string;
          monthlyPriceInDollars: number | null;
          privacyLevel: string;
          createdAt: string;
        }[];
      }
    >;
    githubSshKeys: ForgeQueryProcedure<
      void,
      {
        id: number;
        createdAt: string | null;
        kind: 'authentication' | 'signing';
        title: string;
        key: string;
        readOnly: boolean;
        lastUsed: string | null;
      }[]
    >;
    githubStarGist: ForgeMutationProcedure<
      { id: string; starred: boolean },
      { ok: boolean; starred: boolean }
    >;
    githubStarred: ForgeQueryProcedure<
      { page?: number | undefined; perPage?: number | undefined; login?: string | undefined },
      {
        items: {
          id: number;
          name: string;
          fullName: string;
          owner: string;
          ownerAvatarUrl: string;
          private: boolean;
          fork: boolean;
          archived: boolean;
          description: string | null;
          language: string | null;
          stars: number;
          forks: number;
          openIssues: number;
          defaultBranch: string;
          topics: string[];
          url: string;
          pushedAt: string | null;
        }[];
        hasMore: boolean;
      }
    >;
    githubStarterWorkflows: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        items: {
          path: string;
          exists: boolean;
          id: string;
          name: string;
          description: string;
          category: string;
          filename: string;
          yaml: string;
        }[];
      }
    >;
    githubSubmitPendingReview: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        number: number;
        reviewId: number;
        event: 'APPROVE' | 'REQUEST_CHANGES' | 'COMMENT';
        body?: string | undefined;
      },
      { id: number; state: string }
    >;
    githubSubmitReview: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        number: number;
        event: 'APPROVE' | 'REQUEST_CHANGES' | 'COMMENT';
        body?: string | undefined;
      },
      { id: number; state: string }
    >;
    githubSuggestedActors: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        items: { id: string; login: string; avatarUrl: string; kind: string; copilot: boolean }[];
        copilotAvailable: boolean;
      }
    >;
    githubTags: ForgeQueryProcedure<
      { owner: string; repo: string; page?: number | undefined; perPage?: number | undefined },
      {
        hasMore: boolean;
        items: { name: string; sha: string; tarballUrl: string; zipballUrl: string }[];
      }
    >;
    githubTeamMembers: ForgeQueryProcedure<
      { org: string; teamSlug: string },
      { items: { login: string; avatarUrl: string; role: string | null }[] }
    >;
    githubTeamRepos: ForgeQueryProcedure<
      { org: string; teamSlug: string },
      {
        items: {
          fullName: string;
          private: boolean;
          permissions: { admin: boolean; push: boolean; pull: boolean };
        }[];
      }
    >;
    githubTemplates: ForgeQueryProcedure<
      { owner: string; repo: string; kind: 'pull' | 'issue' },
      {
        config: {
          blankIssuesEnabled: boolean;
          contactLinks: { name: string; url: string; about: string }[];
        };
        templates: {
          name: string;
          description: string;
          title: string;
          path: string;
          body: string;
          fields: {
            id: string;
            description: string;
            type: 'input' | 'markdown' | 'textarea' | 'dropdown' | 'checkboxes';
            options: string[];
            multiple: boolean;
            required: boolean;
            label: string;
            placeholder: string;
          }[];
          labels: string[];
          assignees: string[];
          form: boolean;
        }[];
      }
    >;
    githubThreadSearch: ForgeQueryProcedure<
      {
        owner: string;
        repo: string;
        kind: 'pull' | 'issue';
        page?: number | undefined;
        perPage?: number | undefined;
        state?: 'all' | 'closed' | 'open' | undefined;
        query?: string | undefined;
        label?: string | undefined;
        assignee?: string | undefined;
        author?: string | undefined;
        mentioned?: string | undefined;
        milestone?: string | undefined;
        reviewer?: string | undefined;
        draft?: boolean | undefined;
        merged?: boolean | undefined;
        sort?: 'created' | 'updated' | 'comments' | 'reactions' | 'interactions' | undefined;
      },
      {
        query: string;
        items: {
          number: number;
          id: number;
          createdAt: string;
          updatedAt: string;
          url: string;
          title: string;
          state: string;
          author: { login: string; avatarUrl: string } | null;
          labels: { name: string; color: string }[];
          comments: number;
          assignees: ({ login: string; avatarUrl: string } | null)[];
          draft: boolean;
        }[];
        totalCount: number;
        hasMore: boolean;
        incompleteResults: boolean;
      }
    >;
    githubThreadTimeline: ForgeQueryProcedure<
      { owner: string; repo: string; number: number },
      {
        items: {
          id: number;
          event: string;
          createdAt: string | null;
          actor: { login: string; avatarUrl: string } | null;
          label: { name: string; color: string } | null;
          assignee: { login: string; avatarUrl: string } | null;
          rename: { from: string; to: string } | null;
          commitId: string | null;
          stateReason: string | null;
        }[];
      }
    >;
    githubTopics: ForgeQueryProcedure<
      { page?: number | undefined; perPage?: number | undefined; query?: string | undefined },
      {
        total: number;
        items: {
          name: string;
          displayName: string | null;
          shortDescription: string | null;
          description: string | null;
          featured: boolean;
          curated: boolean;
          createdAt: string;
        }[];
      }
    >;
    githubTransferIssue: ForgeMutationProcedure<
      { owner: string; repo: string; number: number; targetOwner: string; targetRepo: string },
      { number: number; url: string; repoFullName: string }
    >;
    githubTransferRepo: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        newOwner: string;
        newName?: string | undefined;
        teamIds?: number[] | undefined;
      },
      { fullName: string }
    >;
    githubUnblockUser: ForgeMutationProcedure<{ login: string }, { unblocked: string }>;
    githubUnminimizeComment: ForgeMutationProcedure<
      { subjectId: string },
      {
        isMinimized: boolean;
        minimizedReason:
          | 'SPAM'
          | 'ABUSE'
          | 'OFF_TOPIC'
          | 'OUTDATED'
          | 'DUPLICATE'
          | 'RESOLVED'
          | null;
        viewerCanMinimize: boolean;
      }
    >;
    githubUnreadNotificationCount: ForgeQueryProcedure<void, { count: number; capped: boolean }>;
    githubUnresolveReviewThread: ForgeMutationProcedure<{ threadId: string }, { ok: boolean }>;
    githubUpdateAdvisory: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        ghsaId: string;
        summary: string;
        state?: 'closed' | 'published' | 'draft' | undefined;
        description?: string | undefined;
        severity?: 'low' | 'medium' | 'high' | 'critical' | undefined;
        cweIds?: string | undefined;
        vulnerabilities?:
          | {
              ecosystem:
                | 'actions'
                | 'composer'
                | 'other'
                | 'rubygems'
                | 'npm'
                | 'pip'
                | 'maven'
                | 'nuget'
                | 'go'
                | 'rust'
                | 'erlang'
                | 'pub'
                | 'swift';
              name: string;
              vulnerableVersionRange?: string | undefined;
              patchedVersions?: string | undefined;
            }[]
          | undefined;
      },
      {
        ghsaId: string;
        cveId: string | null;
        summary: string;
        description: string;
        severity: string | null;
        state: string;
        author: { login: string; avatarUrl: string } | null;
        createdAt: string | null;
        updatedAt: string | null;
        publishedAt: string | null;
        vulnerabilities: {
          ecosystem: string;
          name: string;
          vulnerableVersionRange: string;
          patchedVersions: string;
        }[];
        cweIds: string[];
        cvssVector: string | null;
        cvssScore: number | null;
      }
    >;
    githubUpdateBranchProtection: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        branch: string;
        requiredReviewCount: number | null;
        enforceAdmins: boolean;
        allowForcePushes: boolean;
        allowDeletions: boolean;
      },
      { updated: string }
    >;
    githubUpdateCodeqlSetup: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        state: 'not-configured' | 'configured';
        querySuite?: 'default' | 'extended' | undefined;
        threatModel?: 'remote' | 'remote_and_local' | undefined;
        languages?:
          | (
              | 'actions'
              | 'go'
              | 'swift'
              | 'python'
              | 'ruby'
              | 'csharp'
              | 'c-cpp'
              | 'java-kotlin'
              | 'javascript-typescript'
            )[]
          | undefined;
      },
      { runUrl: string | null }
    >;
    githubUpdateComment: ForgeMutationProcedure<
      { owner: string; repo: string; commentId: number; body: string },
      { id: number; updatedAt: string; body: string }
    >;
    githubUpdateDiscussion: ForgeMutationProcedure<
      { discussionId: string; title?: string | undefined; body?: string | undefined },
      { ok: boolean }
    >;
    githubUpdateDiscussionComment: ForgeMutationProcedure<
      { commentId: string; body: string },
      { ok: boolean }
    >;
    githubUpdateGist: ForgeMutationProcedure<
      {
        id: string;
        description?: string | undefined;
        files?: { filename: string; content: string | null }[] | undefined;
      },
      { id: string }
    >;
    githubUpdateInvitation: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        invitationId: number;
        permission: 'push' | 'admin' | 'triage' | 'pull' | 'maintain';
      },
      { updated: boolean }
    >;
    githubUpdateIssue: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        number: number;
        title?: string | undefined;
        body?: string | undefined;
        state?: 'closed' | 'open' | undefined;
        stateReason?: 'completed' | 'reopened' | 'not_planned' | undefined;
      },
      { number: number; state: string }
    >;
    githubUpdateOrgSettings: ForgeMutationProcedure<
      {
        org: string;
        profile?:
          | {
              name?: string | undefined;
              description?: string | undefined;
              company?: string | undefined;
              blog?: string | undefined;
              location?: string | undefined;
              email?: string | undefined;
              twitterUsername?: string | undefined;
            }
          | undefined;
        privileges?: Record<string, string | boolean> | undefined;
      },
      { updated: string[] }
    >;
    githubUpdateProject: ForgeMutationProcedure<
      {
        projectId: string;
        title?: string | undefined;
        shortDescription?: string | undefined;
        readme?: string | undefined;
        public?: boolean | undefined;
        closed?: boolean | undefined;
      },
      {
        number: number;
        id: string;
        updatedAt: string;
        public: boolean;
        url: string;
        title: string;
        closed: boolean;
        ownerLogin: string;
        shortDescription: string;
        template: boolean;
        ownerType: string;
        itemCount: number;
      }
    >;
    githubUpdateProjectField: ForgeMutationProcedure<
      {
        fieldId: string;
        name?: string | undefined;
        options?:
          | {
              name: string;
              id?: string | undefined;
              description?: string | undefined;
              color?:
                | 'GRAY'
                | 'BLUE'
                | 'GREEN'
                | 'YELLOW'
                | 'ORANGE'
                | 'RED'
                | 'PINK'
                | 'PURPLE'
                | undefined;
            }[]
          | undefined;
      },
      {
        id: string;
        name: string;
        dataType: string;
        options: { id: string; name: string; description: string; color: string }[];
        iterations: { duration: number; id: string; title: string; startDate: string }[];
      }
    >;
    githubUpdatePullRequest: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        number: number;
        title?: string | undefined;
        body?: string | undefined;
        state?: 'closed' | 'open' | undefined;
        base?: string | undefined;
      },
      { number: number; state: 'closed' | 'open'; title: string }
    >;
    githubUpdatePullRequestBranch: ForgeMutationProcedure<
      { owner: string; repo: string; number: number; expectedHeadSha?: string | undefined },
      { url?: string; message?: string }
    >;
    githubUpdateRelease: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        releaseId: number;
        tag?: string | undefined;
        target?: string | undefined;
        name?: string | undefined;
        body?: string | undefined;
        draft?: boolean | undefined;
        prerelease?: boolean | undefined;
      },
      {
        id: number;
        tag: string;
        name: string | null;
        body: string;
        draft: boolean;
        prerelease: boolean;
        target: string;
        author: { login: string; avatarUrl: string } | null;
        createdAt: string;
        publishedAt: string | null;
        url: string;
        assets: {
          id: number;
          name: string;
          label: string | null;
          size: number;
          downloads: number;
          contentType: string;
          downloadUrl: string;
        }[];
      }
    >;
    githubUpdateRepoAbout: ForgeMutationProcedure<
      { owner: string; repo: string; description: string; homepage: string; topics: string[] },
      { description: string | null; homepage: string | null; topics: string[] }
    >;
    githubUpdateRepoSettings: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        name?: string | undefined;
        description?: string | null | undefined;
        homepage?: string | null | undefined;
        private?: boolean | undefined;
        archived?: boolean | undefined;
        isTemplate?: boolean | undefined;
        defaultBranch?: string | undefined;
        hasIssues?: boolean | undefined;
        hasProjects?: boolean | undefined;
        hasWiki?: boolean | undefined;
        hasDiscussions?: boolean | undefined;
        hasDownloads?: boolean | undefined;
        allowSquashMerge?: boolean | undefined;
        allowMergeCommit?: boolean | undefined;
        allowRebaseMerge?: boolean | undefined;
        allowAutoMerge?: boolean | undefined;
        deleteBranchOnMerge?: boolean | undefined;
        allowForking?: boolean | undefined;
        webCommitSignoffRequired?: boolean | undefined;
        squashMergeCommitTitle?: 'PR_TITLE' | 'COMMIT_OR_PR_TITLE' | undefined;
        squashMergeCommitMessage?: 'PR_BODY' | 'COMMIT_MESSAGES' | 'BLANK' | undefined;
        mergeCommitTitle?: 'PR_TITLE' | 'MERGE_MESSAGE' | undefined;
        mergeCommitMessage?: 'PR_TITLE' | 'PR_BODY' | 'BLANK' | undefined;
      },
      { fullName: string; archived: boolean; private: boolean }
    >;
    githubUpdateReviewComment: ForgeMutationProcedure<
      { owner: string; repo: string; commentId: number; body: string },
      { id: number; updatedAt: string; body: string }
    >;
    githubUpdateRulesetEnforcement: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        rulesetId: number;
        enforcement: 'disabled' | 'active' | 'evaluate';
      },
      { id: number; enforcement: 'disabled' | 'active' | 'evaluate' }
    >;
    githubUpdateTeam: ForgeMutationProcedure<
      {
        org: string;
        teamSlug: string;
        name?: string | undefined;
        description?: string | undefined;
        privacy?: 'secret' | 'closed' | undefined;
      },
      { id: number; slug: string; name: string }
    >;
    githubUpdateTopics: ForgeMutationProcedure<
      { owner: string; repo: string; topics: string[] },
      { topics: string[] }
    >;
    githubUpdateWebhook: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        hookId: number;
        url?: string | undefined;
        contentType?: 'json' | 'form' | undefined;
        secret?: string | undefined;
        insecureSsl?: boolean | undefined;
        events?: string[] | undefined;
        active?: boolean | undefined;
      },
      { id: number; active: boolean }
    >;
    githubUploadFile: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        path: string;
        contentBase64: string;
        message: string;
        branch?: string | undefined;
        sha?: string | undefined;
      },
      { commitSha: string | null; path: string; size: number }
    >;
    githubUpsertEnvironment: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        name: string;
        waitTimer?: number | undefined;
        reviewerUserIds?: number[] | undefined;
        reviewerTeamIds?: number[] | undefined;
        preventSelfReview?: boolean | undefined;
        protectedBranches?: boolean | undefined;
        customBranchPolicies?: boolean | undefined;
      },
      { id: number; name: string }
    >;
    githubUpsertPages: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        buildType?: 'workflow' | 'legacy' | undefined;
        sourceBranch?: string | undefined;
        sourcePath?: '/' | '/docs' | undefined;
        cname?: string | null | undefined;
        httpsEnforced?: boolean | undefined;
        create?: boolean | undefined;
      },
      | { status: 'built' | 'building' | 'errored' | null; url?: string }
      | { status: string; url: null }
    >;
    githubViewer: ForgeQueryProcedure<
      void,
      {
        login: string;
        name: string | null;
        avatarUrl: string;
        url: string;
        bio: string | null;
        publicRepos: number;
        privateRepos: number;
        followers: number;
        following: number;
      }
    >;
    githubWatching: ForgeQueryProcedure<
      { page?: number | undefined; perPage?: number | undefined },
      {
        items: {
          id: number;
          name: string;
          fullName: string;
          owner: string;
          ownerAvatarUrl: string;
          private: boolean;
          fork: boolean;
          archived: boolean;
          description: string | null;
          language: string | null;
          stars: number;
          forks: number;
          openIssues: number;
          defaultBranch: string;
          topics: string[];
          url: string;
          pushedAt: string | null;
        }[];
        hasMore: boolean;
      }
    >;
    githubWebhookDeliveries: ForgeQueryProcedure<
      { owner: string; repo: string; hookId: number },
      {
        items: {
          duration: number;
          id: number;
          action: string | null;
          status: string;
          deliveredAt: string;
          guid: string;
          event: string;
          statusCode: number;
          redelivery: boolean;
        }[];
      }
    >;
    githubWebhooks: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        items: {
          id: number;
          name: string;
          active: boolean;
          events: string[];
          url: string | null;
          contentType: string | null;
          insecureSsl: boolean;
          createdAt: string;
          updatedAt: string;
          lastResponse: { code: number | null; status: string | null } | null;
        }[];
      }
    >;
    githubWiki: ForgeQueryProcedure<
      { owner: string; repo: string },
      {
        enabled: boolean;
        header: string | null;
        branch: string;
        cloneUrl: string;
        sidebar: string | null;
        footer: string | null;
        initialized: boolean;
        cloneError: string | null;
        canPush: boolean;
        pages: { kind: WikiPageKind; title: string; path: string; extension: string }[];
      }
    >;
    githubWikiDeletePage: ForgeMutationProcedure<
      { owner: string; repo: string; path: string },
      { path: string; sha: string }
    >;
    githubWikiHistory: ForgeQueryProcedure<
      { owner: string; repo: string; path: string },
      { entries: { date: string; email: string; author: string; message: string; sha: string }[] }
    >;
    githubWikiPage: ForgeQueryProcedure<
      { owner: string; repo: string; path: string; sha?: string | undefined },
      { path: string; title: string; kind: WikiPageKind; content: string; sha: string | null }
    >;
    githubWikiSavePage: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        title: string;
        content: string;
        path?: string | undefined;
        message?: string | undefined;
      },
      { path: string; title: string; sha: string; created: boolean }
    >;
    githubWikiSearch: ForgeQueryProcedure<
      { owner: string; repo: string; query: string },
      { hits: { title: string; path: string; line: number | null; excerpt: string }[] }
    >;
    githubWorkflowDispatchInputs: ForgeQueryProcedure<
      { owner: string; repo: string; path: string },
      {
        inputs: {
          name: string;
          description: string;
          type: string;
          options: string[];
          required: boolean;
          defaultValue: string;
        }[];
        dispatchable: boolean;
      }
    >;
    githubWorkflowFile: ForgeQueryProcedure<
      { owner: string; repo: string; path: string; ref?: string | undefined },
      {
        path: string;
        size: number;
        sha: string;
        summary: { name: string | null; jobs: string[]; triggers: string[] };
        yaml: string;
        problems: string[];
      }
    >;
    githubWorkflows: ForgeQueryProcedure<
      { owner: string; repo: string; page?: number | undefined; perPage?: number | undefined },
      {
        total: number;
        items: {
          id: number;
          name: string;
          path: string;
          state:
            | 'deleted'
            | 'active'
            | 'disabled_fork'
            | 'disabled_inactivity'
            | 'disabled_manually';
          createdAt: string;
          updatedAt: string;
          url: string;
        }[];
      }
    >;
    githubWriteFile: ForgeMutationProcedure<
      {
        owner: string;
        repo: string;
        path: string;
        content: string;
        message: string;
        branch?: string | undefined;
        sha?: string | undefined;
      },
      { commitSha: string | null; blobSha: string | null; path: string }
    >;
    status: ForgeQueryProcedure<
      void,
      { providerId: string; accountId: string; scopes: string[] }[]
    >;
  };
  githubAuth: ForgePathFilter & {
    cancel: ForgeMutationProcedure<
      void,
      {
        expiresAt: string | null;
        login: string | null;
        hostname: string;
        avatarUrl: string | null;
        scopes: string | null;
        authMethod: 'device' | 'pat' | 'oauth' | null;
        url: string | null;
        error: string | null;
        state: 'pending' | 'error' | 'connected' | 'expired' | 'not-connected';
        code: string | null;
        ghAvailable: boolean;
        deviceFlowEnabled: boolean;
        oauthConfigured: boolean;
        oauthEnabled: boolean;
        oauthHostname: string | null;
      }
    >;
    connectPat: ForgeMutationProcedure<
      { token: string; hostname?: string | undefined },
      {
        expiresAt: string | null;
        login: string | null;
        hostname: string;
        avatarUrl: string | null;
        scopes: string | null;
        authMethod: 'device' | 'pat' | 'oauth' | null;
        url: string | null;
        error: string | null;
        state: 'pending' | 'error' | 'connected' | 'expired' | 'not-connected';
        code: string | null;
        ghAvailable: boolean;
        deviceFlowEnabled: boolean;
        oauthConfigured: boolean;
        oauthEnabled: boolean;
        oauthHostname: string | null;
      }
    >;
    disconnect: ForgeMutationProcedure<
      void,
      {
        expiresAt: string | null;
        login: string | null;
        hostname: string;
        avatarUrl: string | null;
        scopes: string | null;
        authMethod: 'device' | 'pat' | 'oauth' | null;
        url: string | null;
        error: string | null;
        state: 'pending' | 'error' | 'connected' | 'expired' | 'not-connected';
        code: string | null;
        ghAvailable: boolean;
        deviceFlowEnabled: boolean;
        oauthConfigured: boolean;
        oauthEnabled: boolean;
        oauthHostname: string | null;
      }
    >;
    me: ForgeQueryProcedure<
      void,
      {
        expiresAt: string | null;
        login: string | null;
        hostname: string;
        avatarUrl: string | null;
        scopes: string | null;
        authMethod: 'device' | 'pat' | 'oauth' | null;
        url: string | null;
        error: string | null;
        state: 'pending' | 'error' | 'connected' | 'expired' | 'not-connected';
        code: string | null;
        ghAvailable: boolean;
        deviceFlowEnabled: boolean;
        oauthConfigured: boolean;
        oauthEnabled: boolean;
        oauthHostname: string | null;
      }
    >;
    start: ForgeMutationProcedure<
      void | { hostname?: string | undefined } | undefined,
      {
        expiresAt: string | null;
        login: string | null;
        hostname: string;
        avatarUrl: string | null;
        scopes: string | null;
        authMethod: 'device' | 'pat' | 'oauth' | null;
        url: string | null;
        error: string | null;
        state: 'pending' | 'error' | 'connected' | 'expired' | 'not-connected';
        code: string | null;
        ghAvailable: boolean;
        deviceFlowEnabled: boolean;
        oauthConfigured: boolean;
        oauthEnabled: boolean;
        oauthHostname: string | null;
      }
    >;
    startOauth: ForgeMutationProcedure<
      void | { hostname?: string | undefined } | undefined,
      {
        expiresAt: string | null;
        login: string | null;
        hostname: string;
        avatarUrl: string | null;
        scopes: string | null;
        authMethod: 'device' | 'pat' | 'oauth' | null;
        url: string | null;
        error: string | null;
        state: 'pending' | 'error' | 'connected' | 'expired' | 'not-connected';
        code: string | null;
        ghAvailable: boolean;
        deviceFlowEnabled: boolean;
        oauthConfigured: boolean;
        oauthEnabled: boolean;
        oauthHostname: string | null;
      }
    >;
    status: ForgeQueryProcedure<
      void,
      {
        expiresAt: string | null;
        login: string | null;
        hostname: string;
        avatarUrl: string | null;
        scopes: string | null;
        authMethod: 'device' | 'pat' | 'oauth' | null;
        url: string | null;
        error: string | null;
        state: 'pending' | 'error' | 'connected' | 'expired' | 'not-connected';
        code: string | null;
        ghAvailable: boolean;
        deviceFlowEnabled: boolean;
        oauthConfigured: boolean;
        oauthEnabled: boolean;
        oauthHostname: string | null;
      }
    >;
  };
  repos: ForgePathFilter & {
    active: ForgeQueryProcedure<
      void,
      {
        active: { id: string; label: string; fullName: string | null };
        recent: { id: string; label: string; fullName: string | null }[];
      }
    >;
    clone: ForgeMutationProcedure<
      { owner: string; repo: string },
      {
        active: { id: string; label: string; fullName: string | null };
        recent: { id: string; label: string; fullName: string | null }[];
      }
    >;
    local: ForgeQueryProcedure<
      void,
      {
        repos: {
          id: string;
          kind: 'workspace' | 'clone';
          label: string;
          fullName: string | null;
          isGit: boolean;
        }[];
      }
    >;
    mine: ForgeQueryProcedure<
      void,
      {
        connected: boolean;
        total: number;
        repos: {
          updatedAt: string | null;
          description: string | null;
          language: string | null;
          private: boolean;
          stars: number;
          fullName: string;
          cloned: boolean;
        }[];
      }
    >;
    search: ForgeQueryProcedure<
      { query: string },
      {
        total: number;
        repos: {
          updatedAt: string | null;
          description: string | null;
          language: string | null;
          private: boolean;
          stars: number;
          fullName: string;
          cloned: boolean;
        }[];
      }
    >;
    setActive: ForgeMutationProcedure<
      { id: string },
      {
        active: { id: string; label: string; fullName: string | null };
        recent: { id: string; label: string; fullName: string | null }[];
      }
    >;
  };
  git: ForgePathFilter & {
    createBranch: ForgeMutationProcedure<{ name: string; from?: string | undefined }, unknown>;
  };
  files: ForgePathFilter;
}

/** Monaco options the forge code editor renders with (shell-derived). */
export type ForgeMonacoOptions = editor.IStandaloneEditorConstructionOptions &
  editor.IDiffEditorConstructionOptions;

/**
 * The client shell's half of the Repository surface, registered by
 * the client before the panel loads (store/register-forge-host):
 * session, the server API above, panel/browser navigation, the
 * context bus, Monaco theme/options/clipboard, the active-repo store
 * slice, and the shell components that stay client-owned (Hairline
 * empty state, agent Markdown, brand icon). Every member has a
 * signed-out / local-only default, so the panel degrades
 * before/without registration (core boots with the plugin absent).
 */
export interface ForgeHost {
  useSession: () => { data: ForgeSession | null | undefined; isPending: boolean };
  useForgeApi: () => ForgeApi;
  openPanel: (panelId: string) => void;
  openBrowserTab: (options: { url: string; title?: string }) => void;
  makeContextItem: (
    partial: Omit<ContextItem, 'id' | 'capturedAt'> & { id?: string | undefined },
  ) => ContextItem;
  sendItemsToComposer: (
    items: ContextItem[],
    options?: {
      destination?: { kind: 'agent' | 'assistant' } | { kind: 'acp'; agentId?: string };
      message?: string;
    },
  ) => void;
  useMonacoTheme: () => string;
  useMonacoOptions: (overrides?: ForgeMonacoOptions) => ForgeMonacoOptions;
  registerMonacoClipboard: (editor: editor.IStandaloneCodeEditor) => () => void;
  useForgeStore: () => {
    activeRepo: ForgeActiveRepo;
    setActiveRepo: (repo: ForgeActiveRepo) => void;
    requestGithubRepo: (fullName: string) => void;
    githubRepoRequest: { fullName: string; nonce: number } | null;
  };
  getActiveRepo: () => ForgeActiveRepo;
  panelEmpty: ComponentType<{
    kind?: 'nothing-yet' | 'no-results' | 'all-done' | 'offline' | 'no-data';
    title: string;
    description?: string | undefined;
    shortcutHint?: string;
    children?: ReactNode;
  }>;
  markdown: ComponentType<{ text: string; streaming?: boolean | undefined }>;
  brandIcon: ComponentType<{
    icon: SimpleIcon;
    className?: string | undefined;
    color?: string | undefined;
    size?: number | undefined;
  }>;
}
