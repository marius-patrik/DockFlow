import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { TRPCError } from '@trpc/server';
import { runWikiGit } from './run-wiki-git';
import type { WikiClone } from './wiki-clone';

export async function commitAndPushWiki(
  clone: WikiClone,
  token: string,
  identity: { name: string; email: string },
  message: string,
): Promise<string> {
  const added = await runWikiGit(['add', '-A'], { cwd: clone.dir });
  if (!added.ok) throw new TRPCError({ code: 'BAD_GATEWAY', message: 'git add failed' });
  const status = await runWikiGit(['status', '--porcelain'], { cwd: clone.dir });
  if (!status.stdout.trim()) return 'unchanged';
  const committed = await runWikiGit(
    [
      '-c',
      `user.name=${identity.name}`,
      '-c',
      `user.email=${identity.email}`,
      'commit',
      '-m',
      message,
    ],
    { cwd: clone.dir },
  );
  if (!committed.ok) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `Wiki commit failed: ${committed.stderr.trim().split('\n').at(-1) ?? ''}`,
    });
  }
  const pushed = await runWikiGit(['push', 'origin', `HEAD:${clone.branch}`], {
    cwd: clone.dir,
    token,
  });
  if (!pushed.ok) {
    await runWikiGit(['reset', '--hard', `origin/${clone.branch}`], { cwd: clone.dir }).catch(
      (error: unknown) => {
        reportCaughtError('commit and push wiki', error);
      },
    );
    const detail = pushed.stderr.trim().split('\n').slice(-3).join(' ');
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `Wiki push failed (the wiki may have changed, or you may not have write access): ${detail}`,
    });
  }
  const head = await runWikiGit(['rev-parse', 'HEAD'], { cwd: clone.dir });
  return head.stdout.trim();
}
