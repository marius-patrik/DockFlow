import type { DeadKeyEntry, DeadKeyVerdict } from './settings-dead-keys';

export function evaluateDeadKeys(
  defined: string[],
  consumed: ReadonlySet<string>,
  allowlist: DeadKeyEntry[],
): DeadKeyVerdict {
  const violations: string[] = [];
  const warnings: string[] = [];
  const definedSet = new Set<string>();
  for (const key of defined) {
    if (definedSet.has(key)) violations.push(`duplicate defined key in settings.yaml: ${key}`);
    definedSet.add(key);
  }
  const dead = defined.filter((key) => !consumed.has(key));
  const deadSet = new Set(dead);

  const allowed: string[] = [];
  const seen = new Set<string>();
  for (const entry of allowlist) {
    const key = entry.key?.trim() ?? '';
    if (!key) {
      violations.push('allowlist entry missing key');
      continue;
    }
    if (seen.has(key)) violations.push(`duplicate allowlist entry: ${key}`);
    seen.add(key);
    if (!entry.reason?.trim()) {
      violations.push(`allowlist entry missing reason: ${key}`);
      continue;
    }
    if (!definedSet.has(key)) {
      violations.push(`allowlist entry for undefined key (remove it): ${key}`);
    } else if (!deadSet.has(key)) {
      violations.push(`stale allowlist entry, key is now consumed (remove it): ${key}`);
    } else if (!allowed.includes(key)) {
      allowed.push(key);
    }
  }
  for (const key of dead) {
    if (!seen.has(key)) {
      violations.push(
        `dead settings key, never consumed outside definition/defaults/i18n: ${key} — wire it, delete it, or add it to settings-dead-keys.yaml with a reason`,
      );
    }
  }
  if (allowed.length > 0) {
    warnings.push(`${allowed.length} dead settings key(s) allowlisted — count must trend to zero`);
  }
  const deadByGroup: Record<string, number> = {};
  for (const key of dead) {
    const group = key.split('.')[0]!;
    deadByGroup[group] = (deadByGroup[group] ?? 0) + 1;
  }
  return {
    ok: violations.length === 0,
    violations,
    warnings,
    defined: defined.length,
    consumed: defined.filter((key) => consumed.has(key)).length,
    dead,
    allowed,
    deadByGroup,
  };
}
