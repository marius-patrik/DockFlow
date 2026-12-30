import { describe, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { advanceSaveBase } from '../../../packages/client/src/lib/save-queue/advance-save-base';
import { saveWithConflictRetry } from '../../../packages/client/src/lib/save-queue/save-with-conflict-retry';
import { documentProceduresPart03 } from '../../../packages/server/src/document/part-03';
import { DocumentToolError } from '../../../packages/server/src/document-tools';
import { githubPullProcedures } from '../../../packages/server/src/github/pull-procedures';
import { githubSearchNotificationsProcedures } from '../../../packages/server/src/github-search-notifications';
import { isMachineOwner } from '../../../packages/server/src/machine-owner';
import { missingToolMessage } from '../../../packages/server/src/missing-tool-message';
import { t } from '../../../packages/server/src/procedure';
import { tsStructure } from '../../scripts/ts-structure';

const root = path.resolve(import.meta.dir, '../../..');
const structure = (rel: string) => tsStructure(readFileSync(path.join(root, rel), 'utf8'));

/** Signed-in caller with no GitHub connection and no database. */
const caller = t
  .router({ ...githubPullProcedures, ...githubSearchNotificationsProcedures })
  .createCaller({
    session: { user: { id: 'user-1', email: 'owner@example.com' } },
    headers: new Headers(),
  } as never);

/**
 * Desktop console dump 2026-12-28 15:28 CET: sign-in 401 (fresh
 * desktop DB, account did not exist yet), then git/files/hosts/lsp
 * tRPC 403 + /api/watch WS failures (registered owner account had
 * host_access=false), github badge 412 every minute, and scramjet
 * "unrewriteurl: unexpected url" for its own inject scripts.
 */
describe('desktop console errors', () => {
  test('machine owner implicitly has host access', async () => {
    const previous = process.env.DOCKFLOW_OWNER_EMAIL;
    process.env.DOCKFLOW_OWNER_EMAIL = ' Owner@Example.com ';
    try {
      expect(await isMachineOwner({ id: 'user-1', email: 'owner@example.com' })).toBe(true);
      expect(await isMachineOwner({ id: 'user-2', email: 'other@example.com' })).toBe(false);
    } finally {
      if (previous === undefined) delete process.env.DOCKFLOW_OWNER_EMAIL;
      else process.env.DOCKFLOW_OWNER_EMAIL = previous;
    }
    // No configured owner and no database: nobody is implicitly owner.
    expect(await isMachineOwner({ id: 'user-1', email: 'owner@example.com' })).toBe(false);
    // Owner rule lives outside assistant.ts to avoid an import cycle:
    // both has-host-access and settings import it from machine-owner.
    expect(
      structure('packages/server/src/has-host-access.ts').imports.filter((entry) =>
        entry.includes('machine-owner'),
      ),
    ).toEqual(['./machine-owner:isMachineOwner']);
    expect(
      structure('packages/server/src/settings.ts').imports.filter((entry) =>
        entry.includes('machine-owner'),
      ),
    ).toEqual(['./machine-owner:isMachineOwner']);
  });

  test('github unread badge answers empty when not connected', async () => {
    expect(await caller.githubUnreadNotificationCount()).toEqual({ count: 0, capped: false });
  });

  // 2026-12-28 follow-up dump: integrations.githubRepoMeta /
  // githubBranchPullRequest 412 x6 (GitHub not connected, branch card
  // mounts + 60s poll), document.convert 412 x3 (pandoc missing on
  // the serving host), diagrams.update 409 (stale autosave base
  // re-sent on every edit). Expected unavailable/conflict states
  // answer typed results or recover silently — no console spam.
  test('github branch card queries answer typed unavailable when not connected', async () => {
    const unavailable =
      'GitHub is not connected. Use Connect GitHub (device code) or link GitHub from the account menu.';
    expect(
      await caller.githubBranchPullRequest({ owner: 'octo', repo: 'dockflow', branch: 'main' }),
    ).toEqual({ unavailable, pullRequest: null });
    expect(await caller.githubRepoMeta({ owner: 'octo', repo: 'dockflow' })).toEqual({
      unavailable,
      defaultBranch: null,
      labels: [],
      collaborators: [],
    });
    // The card reads the typed result and stops polling while
    // unavailable instead of re-asking every minute.
    const section = structure('packages/client/src/components/source-control/GitHubSection.tsx');
    expect(section.calls.filter((call) => call.startsWith('trpc.integrations.github'))).toEqual([
      'trpc.integrations.githubBranchPullRequest.queryOptions',
      'trpc.integrations.githubCreatePullRequest.mutationOptions',
      'trpc.integrations.githubRepoMeta.queryOptions',
    ]);
    // Evaluate the card's real poll callback, extracted as parsed
    // structure, against unavailable/available query states.
    const pollDir = mkdtempSync(path.join(tmpdir(), 'dockflow-poll-'));
    try {
      const pollFile = path.join(pollDir, 'refetch-interval.mjs');
      writeFileSync(pollFile, `export default ${section.arrowProperties.refetchInterval};\n`);
      const pollModule = (await import(pollFile)) as {
        default: (query: unknown) => number | false;
      };
      const refetchInterval = pollModule.default;
      expect(refetchInterval({ state: { data: { unavailable } } })).toBe(false);
      expect(refetchInterval({ state: { data: { unavailable: null } } })).toBe(60_000);
      expect(refetchInterval({ state: { data: undefined } })).toBe(60_000);
    } finally {
      rmSync(pollDir, { recursive: true, force: true });
    }
  });

  test('missing document converter is typed unavailable, other failures stay errors', async () => {
    expect(missingToolMessage(new DocumentToolError('missing', 'pandoc binary not found'))).toBe(
      'pandoc binary not found',
    );
    expect(missingToolMessage(new DocumentToolError('failed', 'bad input'))).toBeNull();
    expect(missingToolMessage(new DocumentToolError('timeout', 'slow'))).toBeNull();
    expect(missingToolMessage(new Error('boom'))).toBeNull();
    const previous = process.env.PANDOC_BIN;
    process.env.PANDOC_BIN = '/nonexistent/pandoc';
    try {
      const documentCaller = t.router(documentProceduresPart03).createCaller({
        session: { user: { id: 'user-1', email: 'owner@example.com' } },
        headers: new Headers(),
      } as never);
      const result = await documentCaller.convert({ from: 'markdown', to: 'html', input: '# hi' });
      expect(result.format).toBe('html');
      expect(result.text).toBeNull();
      expect(result.bytes).toBe(0);
      expect(result.unavailable).toStartWith('pandoc binary not found at /nonexistent/pandoc');
    } finally {
      if (previous === undefined) delete process.env.PANDOC_BIN;
      else process.env.PANDOC_BIN = previous;
    }
    // Client calls convert through the typed result path.
    expect(
      structure('packages/client/src/panels/document-conversion.ts').calls.filter((call) =>
        call.startsWith('client.document.'),
      ),
    ).toEqual([
      'client.document.compileTypst.mutate',
      'client.document.convert.mutate',
      'client.document.pdf.extractText.mutate',
      'client.document.typst.applyPreamble.mutate',
      'client.document.typst.parse.mutate',
      'client.document.typst.serialize.mutate',
    ]);
  });

  test('diagram autosave recovers from a stale-base 409 instead of re-sending it', async () => {
    const conflict = Object.assign(new Error('Record changed since base'), {
      data: { code: 'CONFLICT', httpStatus: 409 },
    });
    const bases: (string | undefined)[] = [];
    let attempts = 0;
    const saved = await saveWithConflictRetry(
      async (base) => {
        bases.push(base);
        attempts += 1;
        if (attempts === 1) throw conflict;
        return { updatedAt: '2026-12-30T00:00:02.000Z' };
      },
      async () => '2026-12-30T00:00:01.000Z',
      '2026-12-30T00:00:00.000Z',
    );
    expect(bases).toEqual(['2026-12-30T00:00:00.000Z', '2026-12-30T00:00:01.000Z']);
    expect(saved.updatedAt).toBe('2026-12-30T00:00:02.000Z');
    // Non-conflict failures surface immediately, unretried.
    await expect(
      saveWithConflictRetry(
        async () => {
          throw new Error('boom');
        },
        async () => undefined,
        undefined,
      ),
    ).rejects.toThrow('boom');
    // The base only ever moves forward.
    expect(advanceSaveBase('2026-12-30T00:00:02.000Z', '2026-12-30T00:00:01.000Z')).toBe(
      '2026-12-30T00:00:02.000Z',
    );
    expect(advanceSaveBase('2026-12-30T00:00:01.000Z', '2026-12-30T00:00:02.000Z')).toBe(
      '2026-12-30T00:00:02.000Z',
    );
    expect(advanceSaveBase(undefined, '2026-12-30T00:00:02.000Z')).toBe('2026-12-30T00:00:02.000Z');
    // Flow panel autosave is wired through the retry + re-read.
    expect(
      structure('plugins/diagram/components/FlowPanel/part-01.tsx').calls.filter((call) =>
        ['saveWithConflictRetry', 'advanceSaveBase', 'diagramsApi.get'].includes(call),
      ),
    ).toEqual(['advanceSaveBase', 'diagramsApi.get', 'saveWithConflictRetry']);
  });

  test('scramjet masks its own asset paths, query strings included', () => {
    const masked = [
      'transport.js',
      'inject.js',
      'scramjet.js',
      '/scramjet/transport.js',
      '/scramjet/inject.js',
      '/api/browser/assets/scramjet.js',
    ];
    for (const file of [
      'packages/client/assets/scramjet/inject.js',
      'packages/client/assets/scramjet/sw.js',
    ]) {
      expect(
        structure(file).stringArrays.filter((array) => array.includes('transport.js')),
      ).toEqual([masked]);
    }
  });
});
