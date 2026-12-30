/**
 * Staged-rollout + migration directives in updater manifest notes
 * (TODO row 69, UX §22): release notes may carry machine lines —
 * `Rollout: 25%` stages the offer to a deterministic cohort, and
 * each `Migration: <text>` line is a user-facing notice shown before
 * install. Directives are stripped from the display notes so the
 * changelog excerpt stays human copy.
 */
export interface RolloutDirectives {
  /** Cohort percentage 1–100, or null for a full rollout. */
  rolloutPercent: number | null;
  migrations: string[];
  displayNotes: string;
}

export function parseRolloutDirectives(notes: string): RolloutDirectives {
  let rolloutPercent: number | null = null;
  const migrations: string[] = [];
  const kept: string[] = [];
  for (const raw of notes.split('\n')) {
    const line = raw.trim();
    const rollout = /^rollout:\s*(\d{1,3})\s*%$/i.exec(line);
    if (rollout) {
      rolloutPercent = Math.min(100, Math.max(1, Number(rollout[1])));
      continue;
    }
    const migration = /^migration:\s*(.+)$/i.exec(line);
    if (migration?.[1]) {
      migrations.push(migration[1].trim());
      continue;
    }
    kept.push(raw);
  }
  return { rolloutPercent, migrations, displayNotes: kept.join('\n') };
}
