import { bumpManifestDependency } from '@dockflow/client/lib/bump-manifest-dependency';
import { dependabotFixBranchName } from '@dockflow/client/lib/dependabot-fix-branch-name';
import { dependabotFixPrText } from '@dockflow/client/lib/dependabot-fix-pr-text';
import {
  DEPENDABOT_CONFIG_PATH,
  SECURITY_POLICY_PATHS,
} from '@dockflow/client/lib/github-security';
import { mapBypassRequest } from '@dockflow/client/lib/map-bypass-request';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { parseCweIds } from '@dockflow/client/lib/parse-cwe-ids';
import { parseSbom } from '@dockflow/client/lib/parse-sbom';
import { summariseDependencyChanges } from '@dockflow/client/lib/summarise-dependency-changes';
import { validateDependabotConfig } from '@dockflow/client/lib/validate-dependabot-config';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { githubClient, mapUser, ownerRepoInput, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * GitHub security surfaces (parity slice 12, .agents/notes/requirements/github.md §15;
 * contract .agents/notes/plans/github-client.md): security policy file +
 * private vulnerability reporting, repository advisories
 * (create/edit/publish/close, CVE request), dependency graph (SBOM
 * export + dependency-review diff), Dependabot config file, CodeQL
 * default setup, and delegated push-protection bypass requests.
 * Octokit server-side with the signed-in user's token; auto-MCP via
 * the integrations router spread in packages/server/src/trpc.ts. Features a
 * repository has not enabled answer `unavailable` instead of erroring,
 * matching the alerts tab (slice 2).
 */

const MAX_SBOM_PACKAGES = 500;
const MAX_FILE_BYTES = 262_144;

const ghsaInput = ownerRepoInput.extend({
  ghsaId: z
    .string()
    .trim()
    .regex(/^GHSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/i, 'Invalid GHSA id'),
});
const severityInput = z.enum(['critical', 'high', 'medium', 'low']);
const vulnerabilityInput = z.object({
  ecosystem: z.enum([
    'rubygems',
    'npm',
    'pip',
    'maven',
    'nuget',
    'composer',
    'go',
    'rust',
    'erlang',
    'actions',
    'pub',
    'other',
    'swift',
  ]),
  name: z.string().trim().min(1).max(255),
  vulnerableVersionRange: z.string().trim().max(255).optional(),
  patchedVersions: z.string().trim().max(255).optional(),
});

function statusOf(error: unknown): number | undefined {
  return (error as { status?: number | undefined })?.status;
}

/** Run an optional-feature call; 403/404/422 become `unavailable`. */
async function optional<T>(
  operation: () => Promise<T>,
): Promise<{ data: T; unavailable: null } | { data: null; unavailable: string }> {
  try {
    return { data: await operation(), unavailable: null };
  } catch (error) {
    const status = statusOf(error);
    if (status === 403 || status === 404 || status === 422) {
      return {
        data: null,
        unavailable: error instanceof Error ? error.message : 'Not available for this repository.',
      };
    }
    throw error;
  }
}

type Octokit = Awaited<ReturnType<typeof githubClient>>;

/** Read a repo text file; null when it does not exist. */
async function readRepoFile(
  octokit: Octokit,
  owner: string,
  repo: string,
  path: string,
): Promise<{ path: string; content: string; sha: string } | null> {
  try {
    const { data } = await octokit.rest.repos.getContent({ owner, repo, path });
    if (Array.isArray(data) || data.type !== 'file' || !('content' in data)) return null;
    const content = Buffer.from(data.content.replace(/\n/g, ''), 'base64').toString('utf8');
    if (content.length > MAX_FILE_BYTES) {
      throw new TRPCError({
        code: 'PAYLOAD_TOO_LARGE',
        message: `${path} is too large to edit in-app.`,
      });
    }
    return { path, content, sha: data.sha };
  } catch (error) {
    if (statusOf(error) === 404) return null;
    throw error;
  }
}

async function writeRepoFile(
  octokit: Octokit,
  input: { owner: string; repo: string; path: string; content: string; message: string },
  sha: string | undefined,
) {
  const { data } = await octokit.rest.repos.createOrUpdateFileContents(
    omitUndefined({
      owner: input.owner,
      repo: input.repo,
      path: input.path,
      message: input.message,
      content: Buffer.from(input.content, 'utf8').toString('base64'),
      sha,
    }),
  );
  return {
    path: input.path,
    commitSha: data.commit.sha ?? null,
    blobSha: data.content?.sha ?? null,
  };
}

function mapAdvisory(advisory: {
  ghsa_id: string;
  cve_id: string | null;
  summary: string;
  description: string | null;
  severity: string | null;
  state: string;
  author: { login?: string | undefined; avatar_url?: string | undefined } | null;
  created_at: string | null;
  updated_at: string | null;
  published_at: string | null;
  vulnerabilities?: Array<{
    package: { ecosystem: string | null; name: string | null } | null;
    vulnerable_version_range: string | null;
    patched_versions: string | null;
  }> | null;
  cwe_ids?: string[] | null | undefined;
  cvss?: { vector_string: string | null; score: number | null } | null;
}) {
  return {
    ghsaId: advisory.ghsa_id,
    cveId: advisory.cve_id,
    summary: advisory.summary,
    description: advisory.description ?? '',
    severity: advisory.severity,
    state: advisory.state,
    author: mapUser(advisory.author),
    createdAt: advisory.created_at,
    updatedAt: advisory.updated_at,
    publishedAt: advisory.published_at,
    vulnerabilities: (advisory.vulnerabilities ?? []).map((vuln) => ({
      ecosystem: vuln.package?.ecosystem ?? '',
      name: vuln.package?.name ?? '',
      vulnerableVersionRange: vuln.vulnerable_version_range ?? '',
      patchedVersions: vuln.patched_versions ?? '',
    })),
    cweIds: advisory.cwe_ids ?? [],
    cvssVector: advisory.cvss?.vector_string ?? null,
    cvssScore: advisory.cvss?.score ?? null,
  };
}

const advisoryWriteInput = {
  summary: z.string().trim().min(1).max(255),
  description: z.string().max(65_536).default(''),
  severity: severityInput.optional(),
  cweIds: z.string().trim().max(500).default(''),
  vulnerabilities: z.array(vulnerabilityInput).max(20).default([]),
};

function advisoryPayload(input: {
  summary: string;
  description: string;
  severity?: string | undefined;
  cweIds: string;
  vulnerabilities: Array<z.infer<typeof vulnerabilityInput>>;
}) {
  return {
    summary: input.summary,
    description: input.description || input.summary,
    severity: input.severity as 'critical' | 'high' | 'medium' | 'low' | undefined,
    cwe_ids: parseCweIds(input.cweIds),
    vulnerabilities: input.vulnerabilities.map((vuln) =>
      omitUndefined({
        package: { ecosystem: vuln.ecosystem, name: vuln.name },
        vulnerable_version_range: vuln.vulnerableVersionRange || undefined,
        patched_versions: vuln.patchedVersions || undefined,
      }),
    ),
  };
}

export const githubSecurityProcedures = {
  /** Security policy file (first recognised location) + private reporting state. */
  githubSecurityPolicy: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    return runGithub(async () => {
      let policy: { path: string; content: string; sha: string } | null = null;
      for (const path of SECURITY_POLICY_PATHS) {
        policy = await readRepoFile(octokit, input.owner, input.repo, path);
        if (policy) break;
      }
      const reporting = await optional(async () => {
        const { data } = await octokit.rest.repos.checkPrivateVulnerabilityReporting({
          owner: input.owner,
          repo: input.repo,
        });
        return data.enabled;
      });
      return {
        policy,
        privateReporting: reporting.data,
        privateReportingUnavailable: reporting.unavailable,
      };
    });
  }),

  /** Create/update the security policy with a commit. */
  githubSaveSecurityPolicy: protectedProcedure
    .input(
      ownerRepoInput.extend({
        path: z.enum(SECURITY_POLICY_PATHS).default('SECURITY.md'),
        content: z.string().min(1).max(MAX_FILE_BYTES),
        sha: z
          .string()
          .trim()
          .regex(/^[0-9a-f]{40}$/i)
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      return runGithub(() =>
        writeRepoFile(
          octokit,
          { ...input, message: input.sha ? 'Update security policy' : 'Add security policy' },
          input.sha,
        ),
      );
    }),

  githubSetPrivateVulnerabilityReporting: protectedProcedure
    .input(ownerRepoInput.extend({ enabled: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      return runGithub(async () => {
        if (input.enabled) {
          await octokit.rest.repos.enablePrivateVulnerabilityReporting({
            owner: input.owner,
            repo: input.repo,
          });
        } else {
          await octokit.rest.repos.disablePrivateVulnerabilityReporting({
            owner: input.owner,
            repo: input.repo,
          });
        }
        return { enabled: input.enabled };
      });
    }),

  githubAdvisories: protectedProcedure
    .input(
      ownerRepoInput.extend({
        state: z.enum(['draft', 'triage', 'published', 'closed']).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const result = await runGithub(() =>
        optional(async () => {
          const { data } = await octokit.rest.securityAdvisories.listRepositoryAdvisories(
            omitUndefined({
              owner: input.owner,
              repo: input.repo,
              state: input.state,
              per_page: 100,
            }),
          );
          return data.map(mapAdvisory);
        }),
      );
      return { items: result.data ?? [], unavailable: result.unavailable };
    }),

  githubCreateAdvisory: protectedProcedure
    .input(ownerRepoInput.extend(advisoryWriteInput))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.securityAdvisories.createRepositoryAdvisory(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            ...advisoryPayload(input),
          }),
        ),
      );
      return mapAdvisory(data);
    }),

  /** Edit an advisory; state published/closed/draft drives publish/close. */
  githubUpdateAdvisory: protectedProcedure
    .input(
      ghsaInput.extend({
        ...advisoryWriteInput,
        state: z.enum(['draft', 'published', 'closed']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.securityAdvisories.updateRepositoryAdvisory(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            ghsa_id: input.ghsaId,
            state: input.state,
            ...advisoryPayload(input),
          }),
        ),
      );
      return mapAdvisory(data);
    }),

  githubRequestAdvisoryCve: protectedProcedure.input(ghsaInput).mutation(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    await runGithub(() =>
      octokit.rest.securityAdvisories.createRepositoryAdvisoryCveRequest({
        owner: input.owner,
        repo: input.repo,
        ghsa_id: input.ghsaId,
      }),
    );
    return { requested: true };
  }),

  /** Dependency graph: SPDX SBOM packages (capped) for the repo. */
  githubDependencyGraph: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const result = await runGithub(() =>
      optional(async () => {
        const { data } = await octokit.rest.dependencyGraph.exportSbom({
          owner: input.owner,
          repo: input.repo,
        });
        const parsed = parseSbom((data as { sbom?: unknown | undefined }).sbom ?? data);
        return {
          documentName: parsed.documentName,
          total: parsed.total,
          packages: parsed.packages.slice(0, MAX_SBOM_PACKAGES),
          truncated: parsed.total > MAX_SBOM_PACKAGES,
        };
      }),
    );
    return { graph: result.data, unavailable: result.unavailable };
  }),

  /** Dependency review: dependency changes between two refs (base...head). */
  githubDependencyReview: protectedProcedure
    .input(
      ownerRepoInput.extend({
        basehead: z
          .string()
          .trim()
          .min(3)
          .max(512)
          .regex(/^[^\s]+\.\.\.[^\s]+$/, 'Use base...head'),
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const result = await runGithub(() =>
        optional(async () => {
          const { data } = await octokit.rest.dependencyGraph.diffRange({
            owner: input.owner,
            repo: input.repo,
            basehead: input.basehead,
          });
          const changes = (data as Array<Record<string, unknown>>).map((change) => ({
            changeType: String(change.change_type ?? ''),
            ecosystem: String(change.ecosystem ?? ''),
            name: String(change.name ?? ''),
            version: String(change.version ?? ''),
            scope: typeof change.scope === 'string' ? change.scope : null,
            license: typeof change.license === 'string' ? change.license : null,
            vulnerabilities: (
              (change.vulnerabilities as Array<Record<string, unknown>> | undefined) ?? []
            ).map((vuln) => ({
              severity: typeof vuln.severity === 'string' ? vuln.severity : '',
              advisoryGhsaId:
                typeof vuln.advisory_ghsa_id === 'string' ? vuln.advisory_ghsa_id : null,
              advisorySummary:
                typeof vuln.advisory_summary === 'string' ? vuln.advisory_summary : '',
            })),
          }));
          return {
            summary: summariseDependencyChanges(
              data as Array<{
                change_type?: string | undefined;
                name?: string | undefined;
                vulnerabilities?: unknown[] | undefined;
              }>,
            ),
            changes: changes.slice(0, MAX_SBOM_PACKAGES),
          };
        }),
      );
      return { review: result.data, unavailable: result.unavailable };
    }),

  githubDependabotConfig: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const config = await runGithub(() =>
      readRepoFile(octokit, input.owner, input.repo, DEPENDABOT_CONFIG_PATH),
    );
    return { config, problems: config ? validateDependabotConfig(config.content) : [] };
  }),

  githubSaveDependabotConfig: protectedProcedure
    .input(
      ownerRepoInput.extend({
        content: z.string().min(1).max(MAX_FILE_BYTES),
        sha: z
          .string()
          .trim()
          .regex(/^[0-9a-f]{40}$/i)
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const problems = validateDependabotConfig(input.content);
      if (problems.length) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: problems.join(' ') });
      }
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      return runGithub(() =>
        writeRepoFile(
          octokit,
          {
            owner: input.owner,
            repo: input.repo,
            path: DEPENDABOT_CONFIG_PATH,
            content: input.content,
            message: input.sha ? 'Update Dependabot config' : 'Add Dependabot config',
          },
          input.sha,
        ),
      );
    }),

  githubCodeqlSetup: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const result = await runGithub(() =>
      optional(async () => {
        const { data } = await octokit.rest.codeScanning.getDefaultSetup({
          owner: input.owner,
          repo: input.repo,
        });
        return {
          state: data.state ?? 'not-configured',
          languages: data.languages ?? [],
          querySuite: data.query_suite ?? 'default',
          threatModel: data.threat_model ?? 'remote',
          schedule: data.schedule ?? null,
          updatedAt: data.updated_at ?? null,
        };
      }),
    );
    return { setup: result.data, unavailable: result.unavailable };
  }),

  githubUpdateCodeqlSetup: protectedProcedure
    .input(
      ownerRepoInput.extend({
        state: z.enum(['configured', 'not-configured']),
        querySuite: z.enum(['default', 'extended']).optional(),
        threatModel: z.enum(['remote', 'remote_and_local']).optional(),
        languages: z
          .array(
            z.enum([
              'actions',
              'c-cpp',
              'csharp',
              'go',
              'java-kotlin',
              'javascript-typescript',
              'python',
              'ruby',
              'swift',
            ]),
          )
          .max(9)
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.codeScanning.updateDefaultSetup(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            state: input.state,
            query_suite: input.querySuite,
            threat_model: input.threatModel,
            languages: input.languages,
          }),
        ),
      );
      return { runUrl: data.run_url ?? null };
    }),

  /**
   * Delegated push-protection bypass requests. Octokit has no method
   * for this endpoint family yet, so it goes through octokit.request
   * with the documented route; payload mapping is defensive
   * (packages/client/src/lib/github-security.ts) and never carries secret values.
   */
  githubBypassRequests: protectedProcedure
    .input(
      ownerRepoInput.extend({
        status: z
          .enum(['open', 'approved', 'denied', 'expired', 'cancelled', 'completed'])
          .optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const result = await runGithub(() =>
        optional(async () => {
          const { data } = await octokit.request(
            'GET /repos/{owner}/{repo}/bypass-requests/secret-scanning',
            {
              owner: input.owner,
              repo: input.repo,
              request_status: input.status,
              per_page: 100,
            },
          );
          const items = Array.isArray(data) ? data : [];
          return items.map(mapBypassRequest);
        }),
      );
      return { items: result.data ?? [], unavailable: result.unavailable };
    }),

  githubReviewBypassRequest: protectedProcedure
    .input(
      ownerRepoInput.extend({
        number: z.number().int().positive(),
        decision: z.enum(['approve', 'reject']),
        message: z.string().trim().min(1).max(2048),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.request(
          'PATCH /repos/{owner}/{repo}/bypass-requests/secret-scanning/{bypass_request_number}',
          {
            owner: input.owner,
            repo: input.repo,
            bypass_request_number: input.number,
            ...(input.decision === 'approve' ? { approve: true } : { reject: true }),
            message: input.message,
          },
        ),
      );
      return { reviewed: true, decision: input.decision };
    }),

  /**
   * Create a fix PR for an open Dependabot alert (slice 44): re-fetch
   * the alert server-side, bump its manifest to the first patched
   * version on a new branch, open the PR. Refusals are plain errors.
   */
  githubDependabotCreateFixPr: protectedProcedure
    .input(ownerRepoInput.extend({ number: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      return runGithub(async () => {
        const { data: alert } = await octokit.rest.dependabot.getAlert({
          owner: input.owner,
          repo: input.repo,
          alert_number: input.number,
        });
        if (alert.state !== 'open') {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: `Alert #${input.number} is ${alert.state}, not open.`,
          });
        }
        const packageName = alert.dependency?.package?.name ?? '';
        const ecosystem = alert.dependency?.package?.ecosystem ?? '';
        const manifestPath = alert.dependency?.manifest_path ?? '';
        const patchedVersion =
          alert.security_vulnerability?.first_patched_version?.identifier ?? '';
        if (!packageName || !manifestPath || !patchedVersion) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Alert has no package, manifest or patched version to fix.',
          });
        }
        const manifest = await readRepoFile(octokit, input.owner, input.repo, manifestPath);
        if (!manifest) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: `Manifest ${manifestPath} not found on the default branch.`,
          });
        }
        const bump = bumpManifestDependency({
          ecosystem,
          manifestPath,
          content: manifest.content,
          packageName,
          patchedVersion,
        });
        if (!bump.ok) throw new TRPCError({ code: 'BAD_REQUEST', message: bump.reason });
        const { data: repoInfo } = await octokit.rest.repos.get({
          owner: input.owner,
          repo: input.repo,
        });
        const base = repoInfo.default_branch;
        const { data: baseRef } = await octokit.rest.git.getRef({
          owner: input.owner,
          repo: input.repo,
          ref: `heads/${base}`,
        });
        const branch = dependabotFixBranchName(packageName, patchedVersion);
        try {
          await octokit.rest.git.createRef({
            owner: input.owner,
            repo: input.repo,
            ref: `refs/heads/${branch}`,
            sha: baseRef.object.sha,
          });
        } catch (error) {
          if (statusOf(error) === 422) {
            throw new TRPCError({
              code: 'CONFLICT',
              message: `Branch ${branch} already exists — a fix PR may already be open.`,
            });
          }
          throw error;
        }
        const text = dependabotFixPrText({
          alertNumber: input.number,
          packageName,
          ecosystem,
          manifestPath,
          vulnerableRange: alert.security_vulnerability?.vulnerable_version_range ?? null,
          patchedVersion,
          from: bump.from,
          to: bump.to,
          summary: alert.security_advisory?.summary ?? null,
          ghsaId: alert.security_advisory?.ghsa_id ?? null,
          cveId: alert.security_advisory?.cve_id ?? null,
        });
        await octokit.rest.repos.createOrUpdateFileContents({
          owner: input.owner,
          repo: input.repo,
          path: manifestPath,
          branch,
          sha: manifest.sha,
          message: text.title,
          content: Buffer.from(bump.content, 'utf8').toString('base64'),
        });
        const { data: pull } = await octokit.rest.pulls.create({
          owner: input.owner,
          repo: input.repo,
          title: text.title,
          body: text.body,
          head: branch,
          base,
        });
        return {
          number: pull.number,
          url: pull.html_url,
          branch,
          from: bump.from,
          to: bump.to,
        };
      });
    }),
};
