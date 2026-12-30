import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { githubFullNameOf } from '../github-full-name-of';
import { activeHost } from '../hosts/active-host';
import { listRemoteRepos } from '../hosts/list-remote-repos';
import { remoteRepoExists } from '../hosts/remote-repo-exists';
import { listLocalRepos } from '../list-local-repos';
import { hostProcedure, protectedProcedure } from '../procedure';
import { readActiveRepoRecord } from '../read-active-repo-record';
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
    return { repos: host.kind === 'ssh' ? await listRemoteRepos(host) : await listLocalRepos() };
  }),
};
