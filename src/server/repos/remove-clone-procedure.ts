import { rm } from 'node:fs/promises';
import path from 'node:path';
import { CLONES_DIR, DEFAULT_REPO, readActiveRepoRecord, writeActiveRepo } from '../active-repo';
import { hostProcedure } from '../procedure';
import { assertOwnerRepo } from './assert-owner-repo';
import { ownerRepoInput } from './repos-inputs';

export const removeCloneProcedure = {
  /**
   * Undo a clone import (UX §1): removes only the Dockflow-managed
   * clone directory for owner/repo, never a workspace folder, and
   * resets the active repo if it pointed at the removed clone.
   */
  removeClone: hostProcedure.input(ownerRepoInput).mutation(async ({ ctx, input }) => {
    assertOwnerRepo(input.owner, input.repo);
    const destination = path.join(CLONES_DIR, input.owner, input.repo);
    if (!destination.startsWith(CLONES_DIR + path.sep)) throw new Error('Invalid clone path');
    await rm(destination, { recursive: true, force: true });
    const { active } = await readActiveRepoRecord(ctx.session.user.id);
    if (active.id === `clone:${input.owner}/${input.repo}`) {
      await writeActiveRepo(ctx.session.user.id, DEFAULT_REPO);
    }
    return { ok: true as const };
  }),
};
