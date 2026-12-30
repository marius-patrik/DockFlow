/**
 * SQL twin of `legacyNodeId` (nodes-backfill.ts): the
 * deterministic node identity uuid for (owner, kind,
 * sourceId), computed in PostgreSQL so creator lists can
 * anti-join trashed identity rows inside the paging query
 * (database.md §22) instead of post-filtering fetched rows.
 * Built-in `sha256()` (PG11+) over the same
 * `dockflow-node:<owner>:<kind>:<sourceId>` string, first 16
 * bytes, version/variant bits stamped exactly as the JS
 * derivation stamps bytes 6 and 8. Idempotent
 * `create or replace`; migration 0051 carries this verbatim
 * and db-push re-applies it so push-only hosts converge.
 */
export const LEGACY_NODE_ID_SQL = `create or replace function dockflow_legacy_node_id(owner_id text, kind text, source_id bigint)
returns uuid
language sql
immutable
as $$
  select (
    substr(h, 1, 8) || '-' || substr(h, 9, 4) || '-' ||
    lpad(to_hex(128 + (('x' || substr(h, 13, 2))::bit(8)::int & 15)), 2, '0') ||
    substr(h, 15, 2) || '-' ||
    lpad(to_hex(128 + (('x' || substr(h, 17, 2))::bit(8)::int & 63)), 2, '0') ||
    substr(h, 19, 2) || '-' || substr(h, 21, 12)
  )::uuid
  from (
    select encode(
      sha256(convert_to(
        'dockflow-node:' || owner_id || ':' || kind || ':' || source_id::text,
        'UTF8'
      )),
      'hex'
    ) as h
  ) digest;
$$;`;
