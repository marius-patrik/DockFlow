/**
 * Append-only enforcement for history tables (database.md §4, PLAN
 * row 25): `audit_events`, `doc_updates`, `doc_versions`, `doc_snapshots`
 * and `file_versions` are insert-only. A trigger refuses UPDATE and DELETE
 * at the database, so no writer — app, panel SQL or script — can
 * rewrite history. Two narrow exceptions, both explicit:
 *
 * - Account erasure nulls the actor columns (`user_id`/`actor_id`/
 *   `created_by` FK `ON DELETE SET NULL`); an update that only nulls
 *   the listed columns passes, everything else refuses.
 * - The audited purge/erasure job sets the transaction-local
 *   `app.append_only_purge = 'on'` GUC (migrator role) to hard-delete
 *   expired/erased history; ordinary sessions never set it.
 *
 * `outbox_events` is deliberately not guarded: the relay mutates
 * `delivered_at`/`attempts` as its delivery state.
 * Applied by the checked-in migration and by `bun run db:push`.
 */
export const APPEND_ONLY_TABLES: ReadonlyArray<{
  table: string;
  nullableActorColumns: string;
}> = [
  { table: 'audit_events', nullableActorColumns: 'user_id,actor_id' },
  { table: 'doc_updates', nullableActorColumns: 'actor_id' },
  { table: 'doc_versions', nullableActorColumns: 'created_by' },
  { table: 'doc_snapshots', nullableActorColumns: 'created_by' },
  { table: 'file_versions', nullableActorColumns: 'created_by' },
];

export const APPEND_ONLY_SQL = `
create or replace function dockflow_append_only_guard() returns trigger
language plpgsql as $$
declare
  allowed text[] := string_to_array(coalesce(tg_argv[0], ''), ',');
  old_row jsonb;
  new_row jsonb;
  key_name text;
begin
  if coalesce(current_setting('app.append_only_purge', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    raise exception 'append-only table % refuses DELETE', tg_table_name
      using errcode = '42501';
  end if;
  old_row := to_jsonb(old);
  new_row := to_jsonb(new);
  for key_name in select jsonb_object_keys(old_row) loop
    if old_row -> key_name is distinct from new_row -> key_name
       and not (key_name = any (allowed) and new_row -> key_name = 'null'::jsonb) then
      raise exception 'append-only table % refuses UPDATE of %', tg_table_name, key_name
        using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;
${APPEND_ONLY_TABLES.map(
  ({ table, nullableActorColumns }) =>
    `drop trigger if exists ${table}_append_only on ${table};\n` +
    `create trigger ${table}_append_only before update or delete on ${table} ` +
    `for each row execute function dockflow_append_only_guard('${nullableActorColumns}');`,
).join('\n')}
`;
