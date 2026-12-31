/**
 * Reserved per-key row carrying the aggregate settings version
 * (database.md §1/§10, PLAN row 20). Per-key versions alone cannot
 * name a whole-object state: deleting a key removes its version from
 * any sum, so the aggregate could move backwards and alias an older
 * `baseVersion`. This sentinel row's `version` increments on every
 * effective save and is the version the settings API returns/checks;
 * it is filtered out of the assembled object and refused as a user
 * key on save. Migration 0057 seeds it from the old blob row's
 * version, so a client's pre-migration `baseVersion` stays valid.
 */
export const SETTINGS_VERSION_KEY = '__dockflow.settingsVersion';
