/**
 * Expand-phase SQL for migrating a legacy serial PK to UUIDv7
 * (PLAN row 67, issue #305) — the safe first step of expand–contract:
 *
 * 1. Expand (this SQL): add a nullable `uuid_id` column, backfill it
 *    with a UUIDv7 whose timestamp comes from the row's `created_at`
 *    (so backfilled ids sort by creation time like native v7 ids),
 *    and add a unique index. The serial `id` stays the PK; existing
 *    reads/writes keep working unchanged.
 * 2. Dual-write/dual-read in app code: new rows mint `uuid_id` via
 *    `uuidv7ExpandColumn()`'s `$defaultFn`; APIs may expose it.
 * 3. Contract (a later, separately reviewed migration, only after
 *    step 2 is verified in production): `uuid_id` becomes NOT NULL,
 *    FKs repoint, the serial PK and its sequence drop.
 *
 * Nothing here drops or retypes anything, and every statement is
 * idempotent (`IF NOT EXISTS` / `WHERE uuid_id IS NULL`), so the
 * expand migration is safe to re-run and safe to roll forward from.
 * Table/column names are validated as plain identifiers because they
 * are interpolated — this generator only ever receives literals from
 * checked-in migrations, never user input.
 */
export function uuidv7ExpandSql(table: string, createdAtColumn = 'created_at'): string {
  for (const identifier of [table, createdAtColumn]) {
    if (!/^[a-z][a-z0-9_]*$/.test(identifier)) {
      throw new RangeError(`uuidv7ExpandSql: not a plain identifier: ${identifier}`);
    }
  }
  return [
    `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "uuid_id" uuid;`,
    `UPDATE "${table}" SET "uuid_id" = (`,
    `  substr(hex, 1, 8) || '-' || substr(hex, 9, 4) || '-7' || substr(hex, 14, 3)`,
    `  || '-' || substr('89ab', 1 + floor(random() * 4)::int, 1) || substr(hex, 18, 3)`,
    `  || '-' || substr(hex, 21, 12)`,
    `)::uuid`,
    `FROM (`,
    `  SELECT "id",`,
    `    lpad(to_hex((extract(epoch from "${createdAtColumn}") * 1000)::bigint), 12, '0')`,
    `      || substr(replace(gen_random_uuid()::text, '-', ''), 13, 20) AS hex`,
    `  FROM "${table}" WHERE "uuid_id" IS NULL`,
    `) AS backfill`,
    `WHERE "${table}"."id" = backfill."id" AND "${table}"."uuid_id" IS NULL;`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "${table}_uuid_id_idx" ON "${table}" ("uuid_id");`,
  ].join('\n');
}
