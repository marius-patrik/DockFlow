import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { gitInstanceForRoot } from '../git/git-instance-for-root';
import { parseGitForEachRef, syncGitRepoMirror } from '../git-repo-mirror';
import { githubFullNameOf } from '../github-full-name-of';
import { activeHost } from '../hosts/active-host';
import { listRemoteRepos } from '../hosts/list-remote-repos';
import { remoteRepoExists } from '../hosts/remote-repo-exists';
import { listLocalRepos } from '../list-local-repos';
import { hostProcedure, protectedProcedure } from '../procedure';
import { readActiveRepoRecord } from '../read-active-repo-record';
import { requireDb } from '../require-db';
import { resolveRepoRoot } from '../resolve-repo-root';
import { writeActiveRepo } from '../write-active-repo';

export const selectionProcedures = {
  active: protectedProcedure.query(async ({ ctx }) => {
    const host = await activeHost(ctx.session.user.id);
    return readActiveRepoRecord(
      ctx.session.user.id,
      host.kind === 'ssh' ? String(host.id) : 'local',
    );
  }),

  setActive: hostProcedure
    .input(z.object({ id: z.string().min(1).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const host = await activeHost(ctx.session.user.id);
      if (host.kind === 'ssh') {
        if (!(await remoteRepoExists(host, input.id))) {
          throw new TRPCError({ code: 'NOT_FOUND', message: `Unknown repository: ${input.id}` });
        }
        const label =
          input.id === 'remote:.'
            ? host.defaultPath?.trim() || 'Home'
            : (input.id
                .split('/')
                .at(-1)
                ?.replace(/^remote:/, '') ?? input.id);
        const fullName = input.id.startsWith('remote-clone:')
          ? input.id.slice('remote-clone:'.length)
          : null;
        return writeActiveRepo(
          ctx.session.user.id,
          { id: input.id, label, fullName },
          String(host.id),
        );
      }
      const root = await resolveRepoRoot(input.id);
      if (!root) {
        throw new TRPCError({ code: 'NOT_FOUND', message: `Unknown repository: ${input.id}` });
      }
      const label = input.id.startsWith('clone:')
        ? (input.id.split('/')[1] ?? input.id)
        : input.id.slice('local:'.length);
      const fullName =
        (await githubFullNameOf(root)) ??
        (input.id.startsWith('clone:') ? input.id.slice('clone:'.length) : null);
      return writeActiveRepo(ctx.session.user.id, { id: input.id, label, fullName });
    }),

  local: hostProcedure.query(async ({ ctx }) => {
    const host = await activeHost(ctx.session.user.id);
    if (host.kind === 'ssh') return { repos: await listRemoteRepos(host) };
    const repos = await listLocalRepos();
    // Git metadata mirror (database.md §1, PLAN row 17): this scan is
    // what populates git_repos/git_refs, so later repo reads hit
    // Postgres rows instead of shelling out. A repo whose refs cannot
    // be read (corrupt .git) mirrors with no refs rather than failing
    // the whole list.
    const scanned = [];
    for (const repo of repos.filter((entry) => entry.isGit)) {
      const root = await resolveRepoRoot(repo.id);
      if (!root) continue;
      const git = gitInstanceForRoot(root);
      let refs: ReturnType<typeof parseGitForEachRef> = [];
      let headOid: string | null = null;
      let defaultBranch: string | null = null;
      try {
        refs = parseGitForEachRef(
          await git.raw(['for-each-ref', '--format=%(refname)%00%(objectname)']),
        );
        headOid = (await git.raw(['rev-parse', 'HEAD'])).trim() || null;
        defaultBranch =
          (
            await git.raw(['symbolic-ref', '--short', 'HEAD']).catch((error: unknown) => {
              ignoreCaughtError(
                'git symbolic-ref HEAD in selection procedures',
                error,
                'detached HEAD has no default branch; the mirror list still renders',
              );
              return '';
            })
          ).trim() || null;
      } catch (error) {
        ignoreCaughtError(
          'git mirror scan in selection procedures',
          error,
          'unreadable repo mirrors with no refs; the list itself must not fail',
        );
      }
      scanned.push({
        repoId: repo.id,
        label: repo.label,
        storagePath: root,
        githubFullName: repo.fullName,
        defaultBranch,
        headOid,
        refs,
      });
    }
    await syncGitRepoMirror(requireDb(), { ownerId: ctx.session.user.id, repos: scanned });
    return { repos };
  }),
};
