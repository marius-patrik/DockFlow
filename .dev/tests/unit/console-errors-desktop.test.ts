import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DocumentToolError, missingToolMessage } from '../../../packages/server/src/document-tools';

const root = path.resolve(import.meta.dir, '../../..');
const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');

/**
 * Desktop console dump 2026-12-28 15:28 CET: sign-in 401 (fresh
 * desktop DB, account did not exist yet), then git/files/hosts/lsp
 * tRPC 403 + /api/watch WS failures (registered owner account had
 * host_access=false), github badge 412 every minute, and scramjet
 * "unrewriteurl: unexpected url" for its own inject scripts.
 */
describe('desktop console errors', () => {
  test('machine owner implicitly has host access', () => {
    const hostAccess = read('packages/server/src/host-access.ts');
    expect(hostAccess).toContain('isMachineOwner');
    expect(hostAccess).toContain("from './machine-owner'");
    // Owner rule lives outside assistant.ts to avoid an import cycle.
    const owner = read('packages/server/src/machine-owner.ts');
    expect(owner).toContain('DOCKFLOW_OWNER_EMAIL');
    expect(read('packages/server/src/assistant.ts')).toContain("from './machine-owner'");
  });

  test('github unread badge answers empty when not connected', () => {
    const notifications = read('packages/server/src/github-search-notifications.ts');
    const badge = notifications.slice(notifications.indexOf('githubUnreadNotificationCount'));
    expect(badge).toContain('PRECONDITION_FAILED');
    expect(badge).toContain('return { count: 0, capped: false }');
  });

  // 2026-12-28 follow-up dump: integrations.githubRepoMeta /
  // githubBranchPullRequest 412 x6 (GitHub not connected, branch card
  // mounts + 60s poll), document.convert 412 x3 (pandoc missing on
  // the serving host), diagrams.update 409 (stale autosave base
  // re-sent on every edit). Expected unavailable/conflict states
  // answer typed results or recover silently — no console spam.
  test('github branch card queries answer typed unavailable when not connected', () => {
    const client = read('packages/server/src/github/github-client.ts');
    expect(client).toContain('export async function tryGithubClient');
    expect(client).toContain("error.code === 'PRECONDITION_FAILED'");
    const pulls = read('packages/server/src/github/pull-procedures.ts');
    for (const name of ['githubBranchPullRequest', 'githubRepoMeta']) {
      const slice = pulls.slice(pulls.indexOf(name), pulls.indexOf(name) + 900);
      expect(slice).toContain('tryGithubClient');
      expect(slice).toContain('unavailable');
    }
    const section = read('packages/client/src/components/source-control/GitHubSection.tsx');
    expect(section).toContain('branchPr.data?.pullRequest');
    // Poll stops while unavailable instead of re-asking every minute.
    expect(section).toContain('query.state.data?.unavailable ? false : 60_000');
  });

  test('missing document converter is typed unavailable, other failures stay errors', () => {
    expect(missingToolMessage(new DocumentToolError('missing', 'pandoc binary not found'))).toBe(
      'pandoc binary not found',
    );
    expect(missingToolMessage(new DocumentToolError('failed', 'bad input'))).toBeNull();
    expect(missingToolMessage(new DocumentToolError('timeout', 'slow'))).toBeNull();
    expect(missingToolMessage(new Error('boom'))).toBeNull();
    const router = read('packages/server/src/document/part-03.ts');
    const convert = router.slice(router.indexOf('convert: protectedProcedure'));
    expect(convert).toContain('missingToolMessage(error)');
    expect(convert).toContain('unavailable,');
    // Client surfaces it once through the existing error path.
    expect(read('packages/client/src/panels/document-conversion.ts')).toContain(
      'if (result.unavailable) throw new Error(result.unavailable)',
    );
  });

  test('diagram autosave recovers from a stale-base 409 instead of re-sending it', () => {
    const flow = read('plugins/diagram/components/FlowPanel/part-01.tsx');
    expect(flow).toContain('saveWithConflictRetry(');
    expect(flow).toContain('diagramsApi.get(serverId)');
    expect(read('packages/client/src/store/register-diagram-host.ts')).toContain(
      'client.diagrams.get.query({ id })',
    );
    expect(flow).toContain('advanceSaveBase(');
  });

  test('scramjet masks its own asset paths, query strings included', () => {
    for (const file of [
      'packages/client/assets/scramjet/inject.js',
      'packages/client/assets/scramjet/sw.js',
    ]) {
      const source = read(file);
      expect(source).toContain("'/scramjet/transport.js'");
      expect(source).toContain("'/scramjet/inject.js'");
      expect(source).toContain("'/api/browser/assets/scramjet.js'");
    }
  });
});
