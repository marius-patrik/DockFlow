import { SETTINGS_VERSION_KEY } from './settings-version-key';

/**
 * Assemble the flat settings object from per-key rows (database.md
 * §1, PLAN row 20). The aggregate `version` is the sentinel row's
 * counter (`settings-version-key.ts`), falling back to the per-key
 * sum for rows predating it; `updatedAt` is the newest row's stamp.
 * No visible rows = no settings saved yet (null), matching the
 * pre-per-key contract.
 */
export interface SettingsKeyRow {
  key: string;
  value: unknown;
  version: number;
  updatedAt: Date;
}

export interface AssembledSettings {
  data: Record<string, unknown>;
  version: number;
  updatedAt: Date;
}

export function assembleSettingsObject(rows: SettingsKeyRow[]): AssembledSettings | null {
  const visible = rows.filter((row) => row.key !== SETTINGS_VERSION_KEY);
  if (visible.length === 0) return null;
  const data: Record<string, unknown> = {};
  let summed = 0;
  let updatedAt = visible[0]?.updatedAt ?? new Date(0);
  for (const row of rows) {
    if (row.updatedAt.getTime() > updatedAt.getTime()) updatedAt = row.updatedAt;
  }
  for (const row of visible) {
    data[row.key] = row.value;
    summed += row.version;
  }
  const sentinel = rows.find((row) => row.key === SETTINGS_VERSION_KEY);
  return { data, version: sentinel?.version ?? summed, updatedAt };
}
