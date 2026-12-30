import { gitRefs, gitRepos, nodes } from '@dockflow/client/db/schema';
import { and, eq, notInArray } from 'drizzle-orm';
import {
  allocateNodeSiblingName,
  liveSiblingNamesLower,
  lockNodeSiblingScope,
} from './node-sibling-name';
import { ensurePersonalWorkspaceId } from './personal-workspace';
import type { requireDb } from './procedure';

/**
 * Git metadata mirror sync (database.md §1, PLAN row 17): the repo
 * scan (`listLocalRepos`) feeds this sync, which upserts one
 * `git_repos` subtype row per scanned repo (keyed by its `git` node)
 * and replaces its `git_refs` wholesale, so repo lists/search read
 * Postgres rows instead of shelling out per read. Git objects stay in
 * real git; only name -> oid metadata mirrors. Repos the scan no
 * longer sees lose their mirror row (and node) in the same sync.
 */

type Db = ReturnType<typeof requireDb>;

export interface GitRefMirror {
  name: string;
  oid: string;
  kind: 'branch' | 'tag' | 'remote' | 'other';
}

export interface GitRepoScanEntry {
  /** Allowlisted selector id (`local:<name>` / `clone:<owner>/<repo>`). */
  repoId: string;
  label: string;
  storagePath: string;
  githubFullName: string | null;
  defaultBranch: string | null;
  headOid: string | null;
  refs: GitRefMirror[];
}

const OID_PATTERN = /^[0-9a-f]{40}([0-9a-f]{24})?$/;

function refKind(name: string): GitRefMirror['kind'] {
  if (name.startsWith('refs/heads/')) return 'branch';
  if (name.startsWith('refs/tags/')) return 'tag';
  if (name.startsWith('refs/remotes/')) return 'remote';
  return 'other';
}

/**
 * Parse `git for-each-ref --format=%(refname)%00%(objectname)` output
 * (NUL-separated fields, one ref per line). Malformed lines are
 * skipped: a ref the mirror cannot name exactly is not mirrored.
 */
export function parseGitForEachRef(output: string): GitRefMirror[] {
  const refs: GitRefMirror[] = [];
  for (const line of output.split('\n')) {
    const [name, oid] = line.split('\0');
    if (!name || !oid || !OID_PATTERN.test(oid.trim())) continue;
    refs.push({ name: name.trim(), oid: oid.trim(), kind: refKind(name.trim()) });
  }
  return refs;
}

/**
 * Sync the mirror to one scan of an owner's repos. Returns the number
 * of repos mirrored. Node identity is the existing `git_repos` row's
 * node when present, else a fresh `git` node allocated under the
 * sibling-name lock like every other live-node writer.
 */
export async function syncGitRepoMirror(
  db: Db,
  input: { ownerId: string; repos: GitRepoScanEntry[] },
): Promise<number> {
  const workspaceId = await ensurePersonalWorkspaceId(db, input.ownerId);
  const seenRepoIds: string[] = [];
  for (const repo of input.repos) {
    seenRepoIds.push(repo.repoId);
    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ nodeId: gitRepos.nodeId })
        .from(gitRepos)
        .where(and(eq(gitRepos.ownerId, input.ownerId), eq(gitRepos.repoId, repo.repoId)))
        .limit(1);
      let nodeId = existing?.nodeId;
      if (!nodeId) {
        await lockNodeSiblingScope(tx, input.ownerId);
        const taken = await liveSiblingNamesLower(tx, {
          ownerId: input.ownerId,
          parentId: null,
        });
        const name = allocateNodeSiblingName(taken, repo.label);
        const [node] = await tx
          .insert(nodes)
          .values({ ownerId: input.ownerId, workspaceId, kind: 'git', name })
          .returning({ id: nodes.id });
        if (!node) throw new Error(`git mirror: node creation failed for ${repo.repoId}`);
        nodeId = node.id;
      }
      const now = new Date();
      const values = {
        nodeId,
        workspaceId,
        ownerId: input.ownerId,
        repoId: repo.repoId,
        storagePath: repo.storagePath,
        defaultBranch: repo.defaultBranch,
        headOid: repo.headOid && OID_PATTERN.test(repo.headOid) ? repo.headOid : null,
        githubFullName: repo.githubFullName,
        lastScannedAt: now,
        updatedAt: now,
      };
      await tx
        .insert(gitRepos)
        .values(values)
        .onConflictDoUpdate({ target: gitRepos.nodeId, set: values });
      await tx.delete(gitRefs).where(eq(gitRefs.repoNodeId, nodeId));
      if (repo.refs.length > 0) {
        await tx.insert(gitRefs).values(
          repo.refs.map((ref) => ({
            repoNodeId: nodeId as string,
            workspaceId,
            name: ref.name,
            oid: ref.oid,
            kind: ref.kind,
            updatedAt: now,
          })),
        );
      }
    });
  }
  // Repos the scan no longer sees: drop the mirror (node delete
  // cascades git_repos/git_refs).
  const stale = await db
    .select({ nodeId: gitRepos.nodeId })
    .from(gitRepos)
    .where(
      seenRepoIds.length > 0
        ? and(eq(gitRepos.ownerId, input.ownerId), notInArray(gitRepos.repoId, seenRepoIds))
        : eq(gitRepos.ownerId, input.ownerId),
    );
  for (const row of stale) {
    await db.delete(nodes).where(eq(nodes.id, row.nodeId));
  }
  return input.repos.length;
}
