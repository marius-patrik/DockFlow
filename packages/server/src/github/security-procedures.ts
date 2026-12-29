import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { protectedProcedure } from '../procedure';
import { githubClient } from './github-client';
import { ownerRepoInput } from './github-inputs';
import { runGithub } from './run-github';

export const githubSecurityProcedures = {
  githubSecurityAlerts: protectedProcedure
    .input(
      ownerRepoInput.extend({
        kind: z.enum(['dependabot', 'code-scanning', 'secret-scanning']),
        state: z.enum(['open', 'dismissed', 'fixed', 'auto_dismissed', 'resolved']).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo, per_page: 100 };
      type Item = {
        number: number;
        state: string;
        createdAt: string;
        updatedAt: string;
        url: string;
        summary: string;
        severity: string | null;
        detail: string;
      };
      const lines = (parts: Array<string | null | undefined>) => parts.filter(Boolean).join('\n');
      const fetchItems = async (): Promise<Item[]> => {
        if (input.kind === 'dependabot') {
          const state = input.state && input.state !== 'resolved' ? input.state : undefined;
          const alerts = await octokit.paginate(octokit.rest.dependabot.listAlertsForRepo, {
            ...base,
            state,
          });
          return alerts.slice(0, 500).map((alert) => ({
            number: alert.number,
            state: alert.state,
            createdAt: alert.created_at,
            updatedAt: alert.updated_at,
            url: alert.html_url,
            summary: alert.security_advisory?.summary ?? 'Dependabot alert',
            severity: alert.security_advisory?.severity ?? null,
            detail: lines([
              alert.dependency?.package
                ? `Package: ${alert.dependency.package.name} (${alert.dependency.package.ecosystem})`
                : null,
              alert.dependency?.manifest_path
                ? `Manifest: ${alert.dependency.manifest_path}`
                : null,
              alert.security_advisory?.cve_id ? `CVE: ${alert.security_advisory.cve_id}` : null,
              alert.security_advisory?.ghsa_id ? `GHSA: ${alert.security_advisory.ghsa_id}` : null,
              alert.security_vulnerability?.vulnerable_version_range
                ? `Vulnerable: ${alert.security_vulnerability.vulnerable_version_range}`
                : null,
              alert.security_vulnerability?.first_patched_version?.identifier
                ? `Patched in: ${alert.security_vulnerability.first_patched_version.identifier}`
                : null,
              alert.dismissed_reason ? `Dismissed: ${alert.dismissed_reason}` : null,
            ]),
          }));
        }
        if (input.kind === 'code-scanning') {
          const state =
            input.state === 'open' || input.state === 'dismissed' || input.state === 'fixed'
              ? input.state
              : undefined;
          const alerts = await octokit.paginate(
            octokit.rest.codeScanning.listAlertsForRepo,
            omitUndefined({ ...base, state }),
          );
          return alerts.slice(0, 500).map((alert) => {
            const location = alert.most_recent_instance?.location;
            return {
              number: alert.number,
              state: alert.state ?? '',
              createdAt: alert.created_at,
              updatedAt: alert.updated_at ?? alert.created_at,
              url: alert.html_url,
              summary: alert.rule?.description ?? alert.rule?.id ?? 'Code scanning alert',
              severity: alert.rule?.security_severity_level ?? alert.rule?.severity ?? null,
              detail: lines([
                alert.rule?.id ? `Rule: ${alert.rule.id}` : null,
                alert.rule?.full_description,
                alert.tool?.name
                  ? `Tool: ${alert.tool.name}${alert.tool.version ? ` ${alert.tool.version}` : ''}`
                  : null,
                location?.path
                  ? `Location: ${location.path}${location.start_line ? `:${location.start_line}` : ''}`
                  : null,
                alert.most_recent_instance?.message?.text,
                alert.dismissed_reason ? `Dismissed: ${alert.dismissed_reason}` : null,
              ]),
            };
          });
        }
        const state =
          input.state === 'open' || input.state === 'resolved' ? input.state : undefined;
        const alerts = await octokit.paginate(octokit.rest.secretScanning.listAlertsForRepo, {
          ...base,
          state,
        });
        return alerts.slice(0, 500).map((alert) => ({
          number: alert.number ?? 0,
          state: alert.state ?? '',
          createdAt: alert.created_at ?? '',
          updatedAt: alert.updated_at ?? alert.created_at ?? '',
          url: alert.html_url ?? '',
          summary: alert.secret_type_display_name ?? alert.secret_type ?? 'Secret scanning alert',
          severity: null,
          detail: lines([
            alert.secret_type ? `Type: ${alert.secret_type}` : null,
            alert.validity ? `Validity: ${alert.validity}` : null,
            alert.resolution ? `Resolution: ${alert.resolution}` : null,
            alert.push_protection_bypassed ? 'Push protection was bypassed' : null,
          ]),
        }));
      };
      try {
        return { items: await fetchItems(), unavailable: null as string | null };
      } catch (error) {
        const status = (error as { status?: number })?.status;
        if (status === 403 || status === 404 || status === 422) {
          return {
            items: [] as Item[],
            unavailable: error instanceof Error ? error.message : 'Security alerts unavailable',
          };
        }
        return runGithub(async () => {
          throw error;
        });
      }
    }),

  githubDismissSecurityAlert: protectedProcedure
    .input(
      ownerRepoInput.extend({
        kind: z.enum(['dependabot', 'code-scanning', 'secret-scanning']),
        number: z.number().int().positive(),
        reason: z.string().trim().max(100).optional(),
        comment: z.string().max(8192).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo, alert_number: input.number };
      // Free-form client reason -> each API's enum (normalised key lookup).
      const key = (input.reason ?? '').toLowerCase().replace(/[\s-]+/g, '_');
      const pick = <T extends string>(map: Record<string, T>, fallback: T): T => {
        if (!key) return fallback;
        const mapped = map[key];
        if (!mapped) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: `Invalid dismiss reason "${input.reason}". Valid: ${Object.keys(map).join(', ')}`,
          });
        }
        return mapped;
      };
      if (input.kind === 'dependabot') {
        const dismissedReason = pick(
          {
            fix_started: 'fix_started',
            inaccurate: 'inaccurate',
            false_positive: 'inaccurate',
            no_bandwidth: 'no_bandwidth',
            not_used: 'not_used',
            tolerable_risk: 'tolerable_risk',
            wont_fix: 'tolerable_risk',
            "won't_fix": 'tolerable_risk',
          } as const,
          'tolerable_risk',
        );
        const { data } = await runGithub(() =>
          octokit.rest.dependabot.updateAlert(
            omitUndefined({
              ...base,
              state: 'dismissed' as const,
              dismissed_reason: dismissedReason,
              dismissed_comment: input.comment,
            }),
          ),
        );
        return { ok: true, state: data.state };
      }
      if (input.kind === 'code-scanning') {
        const dismissedReason = pick(
          {
            false_positive: 'false positive',
            wont_fix: "won't fix",
            "won't_fix": "won't fix",
            used_in_tests: 'used in tests',
          } as const,
          "won't fix",
        );
        const { data } = await runGithub(() =>
          octokit.rest.codeScanning.updateAlert(
            omitUndefined({
              ...base,
              state: 'dismissed' as const,
              dismissed_reason: dismissedReason,
              dismissed_comment: input.comment,
            }),
          ),
        );
        return { ok: true, state: data.state };
      }
      const resolution = pick(
        {
          false_positive: 'false_positive',
          wont_fix: 'wont_fix',
          "won't_fix": 'wont_fix',
          revoked: 'revoked',
          used_in_tests: 'used_in_tests',
        } as const,
        'wont_fix',
      );
      const { data } = await runGithub(() =>
        octokit.rest.secretScanning.updateAlert(
          omitUndefined({
            ...base,
            state: 'resolved' as const,
            resolution,
            resolution_comment: input.comment,
          }),
        ),
      );
      return { ok: true, state: data.state };
    }),
};
