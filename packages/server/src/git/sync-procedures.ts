import { remoteGit } from '../hosts/remote-git';
import { hostProcedure } from '../procedure';
import { gitForUser } from './git-for-user';
import { remoteHost } from './remote-host';
import { runGit } from './run-git';

export const gitSyncProcedures = {
  fetch: hostProcedure.mutation(async ({ ctx }) => {
    const remote = await remoteHost(ctx.session.user.id);
    if (remote) {
      const output = await remoteGit(remote, ['fetch', '--all', '--prune']);
      return { output: output.trim() || 'Fetch complete' };
    }
    const { git } = await gitForUser(ctx.session.user.id);
    const result = await runGit(() => git.fetch(['--all', '--prune']));
    return { output: result.raw.trim() || 'Fetch complete' };
  }),

  pull: hostProcedure.mutation(async ({ ctx }) => {
    const remote = await remoteHost(ctx.session.user.id);
    if (remote) {
      const output = await remoteGit(remote, ['pull']);
      return { output: output.trim() || 'Already up to date' };
    }
    const { git } = await gitForUser(ctx.session.user.id);
    const result = await runGit(() => git.pull());
    const { changes, insertions, deletions } = result.summary;
    return {
      output:
        changes === 0
          ? 'Already up to date'
          : `Pulled ${result.files.length} file(s): ${insertions} insertion(s), ${deletions} deletion(s)`,
    };
  }),

  push: hostProcedure.mutation(async ({ ctx }) => {
    const remote = await remoteHost(ctx.session.user.id);
    if (remote) {
      const output = await remoteGit(remote, ['push']);
      return { output: output.trim() || 'Everything up-to-date' };
    }
    const { git } = await gitForUser(ctx.session.user.id);
    const result = await runGit(() => git.push());
    const updated = result.pushed.filter((item) => !item.alreadyUpdated);
    return {
      output:
        updated.length === 0
          ? 'Everything up-to-date'
          : `Pushed ${updated.map((item) => `${item.local} -> ${item.remote}`).join(', ')}`,
    };
  }),

  remotes: hostProcedure.query(async ({ ctx }) => {
    const remote = await remoteHost(ctx.session.user.id);
    if (remote) {
      const out = await remoteGit(remote, ['remote', '-v']);
      const seen = new Map<string, string>();
      for (const line of out.split('\n')) {
        const m = /^(\S+)\s+(\S+)\s+\(fetch\)/.exec(line);
        if (m) seen.set(m[1] ?? '', m[2] ?? '');
      }
      return { remotes: [...seen].map(([name, url]) => ({ name, url })) };
    }
    const { git } = await gitForUser(ctx.session.user.id);
    const remotes = await runGit(() => git.getRemotes(true));
    return {
      remotes: remotes.map((remote) => ({ name: remote.name, url: remote.refs.fetch })),
    };
  }),
};
