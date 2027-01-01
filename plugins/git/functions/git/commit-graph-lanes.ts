export interface GraphCommit {
  hash: string;
  parents: readonly string[];
}

export interface GraphRow {
  hash: string;
  /** Lane index this commit's dot sits in. */
  lane: number;
  /** A lane was already waiting for this commit, so a line enters the dot from above. */
  hasIncoming: boolean;
  /** Lanes passing through this row (for vertical lines). */
  throughLanes: number[];
  /** Lane the first parent continues in (same as lane normally). */
  parentLane: number | null;
  /** Extra parent lanes for merges. */
  mergeLanes: number[];
  /** Total lanes in use at this row (width of the graph gutter). */
  laneCount: number;
}

/**
 * Assign history-graph lanes for commits in newest-first order:
 * each commit takes the lane expecting it (or a fresh lane), its
 * first parent inherits that lane, extra parents open/reuse lanes,
 * and lanes whose expected commit never appears close. Pure and
 * total — linear history is one lane, a merge opens a second lane
 * that closes at the merge base.
 */
export function commitGraphLanes(commits: readonly GraphCommit[]): GraphRow[] {
  // lanes[i] = hash that lane is waiting to reach, or null (free).
  const lanes: Array<string | null> = [];
  const rows: GraphRow[] = [];
  const claimLane = (hash: string): number => {
    const existing = lanes.indexOf(hash);
    if (existing >= 0) return existing;
    const free = lanes.indexOf(null);
    if (free >= 0) {
      lanes[free] = hash;
      return free;
    }
    lanes.push(hash);
    return lanes.length - 1;
  };
  for (const commit of commits) {
    const hasIncoming = lanes.includes(commit.hash);
    const lane = claimLane(commit.hash);
    const throughLanes = lanes
      .map((waiting, index) => (waiting !== null && index !== lane ? index : -1))
      .filter((index) => index >= 0);
    const [firstParent, ...extraParents] = commit.parents;
    let parentLane: number | null = null;
    if (firstParent) {
      const existing = lanes.indexOf(firstParent);
      if (existing >= 0 && existing !== lane) {
        parentLane = existing;
        lanes[lane] = null;
      } else {
        lanes[lane] = firstParent;
        parentLane = lane;
      }
    } else {
      lanes[lane] = null;
    }
    const mergeLanes = extraParents.map((parent) => claimLane(parent));
    const laneCount = Math.max(
      lane + 1,
      ...throughLanes.map((index) => index + 1),
      ...mergeLanes.map((index) => index + 1),
      parentLane === null ? 0 : parentLane + 1,
    );
    rows.push({
      hash: commit.hash,
      lane,
      hasIncoming,
      throughLanes,
      parentLane,
      mergeLanes,
      laneCount,
    });
  }
  return rows;
}
