import { domainOf } from './domain-of';
import type { BatchItem, PlanRow } from './efficiency';

const BLOCKED =
  /\b(blocked|maintainer|human run|host action|live auth|approval needed|dependency approval|not provisioned|enrol|verify .*desktop|signing)\b/i;

function openBoxes(row: PlanRow): number {
  const match = row.status.match(/(\d+) open boxes/);
  return match ? Number(match[1]) : 1;
}

/**
 * Frozen closable batch: priority first, near-complete before broad
 * checklist rows, blocked/human/host rows excluded, then greedy
 * collision partition so one owner holds a domain where possible
 * and both sides stay balanced.
 */
export function selectBatch(rows: PlanRow[], size = 16): BatchItem[] {
  const rank = (p: string) => ({ P0: 0, P1: 1, P2: 2, P3: 3 })[p] ?? 4;
  const candidates = rows
    .filter((row) => !BLOCKED.test(`${row.name} ${row.status}`))
    .sort(
      (a, b) =>
        rank(a.priority) - rank(b.priority) ||
        openBoxes(a) - openBoxes(b) ||
        Number(b.active) - Number(a.active) ||
        a.number - b.number,
    )
    .slice(0, size);
  const counts = { percy: 0, annie: 0 };
  const domainOwner = new Map<string, 'percy' | 'annie'>();
  return candidates.map((row) => {
    const domain = domainOf(row);
    let owner = domainOwner.get(domain);
    if (!owner || Math.abs(counts.percy - counts.annie) >= 2) {
      owner = counts.percy <= counts.annie ? 'percy' : 'annie';
      if (!domainOwner.has(domain)) domainOwner.set(domain, owner);
    }
    counts[owner]++;
    return {
      ...row,
      domain,
      owner,
      closable: openBoxes(row) <= 3,
      reason: row.active ? 'active branch, finish and land' : 'unclaimed closable unit',
    };
  });
}
