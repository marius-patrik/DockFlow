export interface HistoryGraphRow {
  hash: string;
  /** Column this commit's dot sits in (0 = first-parent mainline). */
  lane: number;
  /** Lanes with a vertical line passing through this row. */
  throughLanes: number[];
  /** Parent hashes, for drawing edges to the rows below. */
  parents: string[];
  isMerge: boolean;
}

/**
 * Assign history-graph lanes newest-first: a commit takes the lane
 * that was waiting for it (its child reserved it), its first parent
 * keeps that lane, extra parents (merges) open or reuse lanes, and
 * lanes whose commit never appears close after their last row.
 */
export function historyGraphLanes(
  commits: Array<{ hash: string; parents?: string[] }>,
): HistoryGraphRow[] {
  // lane -> hash the lane is waiting to reach
  const waiting: Array<string | null> = [];
  const rows: HistoryGraphRow[] = [];
  for (const commit of commits) {
    const parents = commit.parents ?? [];
    let lane = waiting.indexOf(commit.hash);
    if (lane === -1) {
      lane = waiting.indexOf(null);
      if (lane === -1) {
        lane = waiting.length;
        waiting.push(null);
      }
    }
    // Other lanes also waiting for this commit converge into it.
    for (let i = 0; i < waiting.length; i++) {
      if (i !== lane && waiting[i] === commit.hash) waiting[i] = null;
    }
    waiting[lane] = parents[0] ?? null;
    for (const parent of parents.slice(1)) {
      if (!waiting.includes(parent)) {
        const free = waiting.indexOf(null);
        if (free === -1) waiting.push(parent);
        else waiting[free] = parent;
      }
    }
    rows.push({
      hash: commit.hash,
      lane,
      throughLanes: waiting.flatMap((hash, index) => (hash ? [index] : [])),
      parents,
      isMerge: parents.length > 1,
    });
  }
  return rows;
}
