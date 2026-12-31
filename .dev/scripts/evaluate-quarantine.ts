import { DAY_MS } from '@dockflow/plugin-music/functions/music-stats';
import {
  MAX_QUARANTINE_DAYS,
  type QuarantineEntry,
  type QuarantineVerdict,
  type SkipSite,
} from './flaky-quarantine';
import { parseDate } from './flaky-quarantine-parse-date';

function checkEntryDates(
  entry: QuarantineEntry,
  label: string,
  todayMs: number | null,
  violations: string[],
  warnings: string[],
): void {
  const added = parseDate(entry.added);
  const expires = parseDate(entry.expires);
  if (added === null) violations.push(`entry has invalid added date: ${label}`);
  if (expires === null) violations.push(`entry has invalid expires date: ${label}`);
  if (added === null || expires === null) return;
  if (expires <= added) violations.push(`entry expires on/before it was added: ${label}`);
  if (expires - added > MAX_QUARANTINE_DAYS * DAY_MS) {
    violations.push(
      `entry quarantined longer than ${MAX_QUARANTINE_DAYS} days: ${label} (${entry.added} -> ${entry.expires})`,
    );
  }
  if (todayMs !== null && expires < todayMs) {
    violations.push(`quarantine expired ${entry.expires} (owner ${entry.owner}): ${label}`);
  } else if (todayMs !== null && expires - todayMs <= 7 * DAY_MS) {
    warnings.push(`quarantine expires ${entry.expires} (owner ${entry.owner}): ${label}`);
  }
}

export function evaluateQuarantine(
  entries: QuarantineEntry[],
  skips: SkipSite[],
  today: string,
): QuarantineVerdict {
  const violations: string[] = [];
  const warnings: string[] = [];
  const todayMs = parseDate(today);
  if (todayMs === null) violations.push(`invalid today date: ${today}`);

  const seen = new Set<string>();
  const matchedSkips = new Set<SkipSite>();
  for (const entry of entries) {
    const label = `${entry.file} :: ${entry.test || '(no test name)'}`;
    const key = `${entry.file}::${entry.test}`;
    if (seen.has(key)) violations.push(`duplicate quarantine entry: ${label}`);
    seen.add(key);
    if (!entry.file.startsWith('.dev/tests/'))
      violations.push(`entry outside .dev/tests/: ${label}`);
    if (!entry.test.trim()) violations.push(`entry missing test name: ${label}`);
    if (!entry.owner.trim()) violations.push(`entry missing owner: ${label}`);
    if (!entry.reason.trim()) violations.push(`entry missing reason: ${label}`);
    checkEntryDates(entry, label, todayMs, violations, warnings);
    const matches = skips.filter(
      (skip) => skip.file === entry.file && skip.text.includes(entry.test),
    );
    if (matches.length === 0) {
      violations.push(`stale quarantine entry, no matching skip (remove it): ${label}`);
    }
    for (const match of matches) matchedSkips.add(match);
  }
  for (const skip of skips) {
    if (!matchedSkips.has(skip)) {
      violations.push(
        `unregistered skip at ${skip.file}:${skip.line} — register it in flaky-quarantine.yaml with owner/reason/expiry or unskip: ${skip.text}`,
      );
    }
  }
  if (entries.length > 0) {
    warnings.push(
      `${entries.length} test(s) quarantined — count must trend to zero (.agents/notes/plans/autonomy.md item 13)`,
    );
  }
  return { ok: violations.length === 0, violations, warnings, active: entries.length };
}
