/**
 * Client-working freeze (2026-12-28 17:06 CET: "the app
 * with what is implemented to be fully working before we start
 * implementing more, I cant use the client rn").
 *
 * While `.agents/freeze.json` has `"active": true`, automation
 * (branch hygiene, land-all) may only arm/land batch PRs and
 * fix/process/client PRs. Feature constituents and new
 * implementation are never armed, and if something re-arms them
 * hygiene disarms them on its next run. Held PR numbers are
 * disarmed unconditionally. Lifting the freeze is one reviewed
 * change: set `"active": false` (or delete the file).
 * `DOCKFLOW_FREEZE=0|1` overrides the file for a single run.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export interface ClientFreeze {
  active: boolean;
  /** PRs explicitly allowed to stay armed (already-implemented fix batches). */
  allowedPrNumbers: number[];
  /** PRs explicitly held: never armed, disarmed if re-armed. */
  heldPrNumbers: number[];
  reason?: string;
}

export const NO_FREEZE: ClientFreeze = { active: false, allowedPrNumbers: [], heldPrNumbers: [] };

const numbers = (value: unknown): number[] =>
  Array.isArray(value) ? value.filter((n): n is number => Number.isInteger(n)) : [];

/** Parse freeze config text; malformed/missing config = no freeze. */
export function parseClientFreeze(text: string | null | undefined): ClientFreeze {
  if (!text) return NO_FREEZE;
  try {
    const raw = JSON.parse(text) as Record<string, unknown>;
    return {
      active: raw.active === true,
      allowedPrNumbers: numbers(raw.allowedPrNumbers),
      heldPrNumbers: numbers(raw.heldPrNumbers),
      ...(typeof raw.reason === 'string' ? { reason: raw.reason } : {}),
    };
  } catch {
    return NO_FREEZE;
  }
}

export function loadClientFreeze(root: string): ClientFreeze {
  const override = process.env.DOCKFLOW_FREEZE;
  const file = path.join(root, '.agents', 'freeze.json');
  const freeze = parseClientFreeze(existsSync(file) ? readFileSync(file, 'utf8') : null);
  if (override === '0') return { ...freeze, active: false };
  if (override === '1') return { ...freeze, active: true };
  return freeze;
}

/** Batch/landing branches: completing already-implemented work. */
export const isBatchBranch = (branch: string | undefined): boolean =>
  /(?:^|\/)(?:land-batch-|mega-batch|coordinator-land-|land-track|land-speculative)/.test(
    branch ?? '',
  ) || /wave-land(?:-|$)/.test(branch ?? '');

const ALLOWED_LABELS = new Set(['freeze-allowed', 'fix', 'process', 'client']);
const ALLOWED_TITLE = /^(fix|ci|chore|docs|test|perf|revert)(\([^)]*\))?!?:/i;
const ALLOWED_BRANCH =
  /(?:^|[-/])(fix|hygiene|freeze|process|client|console|desktop-trial|admission|speculative|lever|land)(?:[-/]|$)/;

export interface FreezePr {
  number: number;
  headRefName?: string;
  title?: string;
  labels?: { name: string }[];
}

/**
 * May automation arm/land this PR under the freeze? Default is
 * NO: a PR must prove it is a batch or fix/process/client work
 * (allowlist, batch branch, label, conventional fix-type title,
 * or fix/process branch name). Feature work never qualifies.
 */
export function freezeAllowsPr(pr: FreezePr, freeze: ClientFreeze): boolean {
  if (!freeze.active) return true;
  if (freeze.heldPrNumbers.includes(pr.number)) return false;
  if (freeze.allowedPrNumbers.includes(pr.number)) return true;
  if (isBatchBranch(pr.headRefName)) return true;
  if ((pr.labels ?? []).some((l) => ALLOWED_LABELS.has(l.name))) return true;
  if (ALLOWED_TITLE.test(pr.title ?? '')) return true;
  return ALLOWED_BRANCH.test(pr.headRefName ?? '');
}

/** Same gate for a bare branch tip (land-all selection). */
export function freezeAllowsBranch(branch: string, freeze: ClientFreeze): boolean {
  if (!freeze.active) return true;
  return isBatchBranch(branch) || ALLOWED_BRANCH.test(branch);
}
