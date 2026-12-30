/**
 * Settings/layouts named-rows transform (database.md §1, PLAN row
 * 20, migration 0057): `user_settings` one blob per user becomes
 * per-key rows `user_settings(user_id, key, value, version)` plus
 * the `workspace_settings` defaults table, and `layouts` one blob
 * per user becomes named rows
 * `layouts(id, user_id, workspace_id, name, state, schema_version,
 * version)` with the existing blob as the `Default` layout.
 *
 * The transform is data-preserving: every settings key explodes to
 * its own row carrying the blob's schema_version/version/updated_at,
 * and a sentinel `__dockflow.settingsVersion` row carries the blob
 * version so a client's pre-migration `baseVersion` stays valid
 * (see `settings-rows/settings-version-key.ts`). Layout ids mint as
 * UUIDv7 from `updated_at`, like the serial-PK expand backfill.
 *
 * Applied by migration 0057 for production and by `db:push` before
 * drizzle-kit when the old blob shape is present (the serving host
 * updates schema via push, so this is its migration path; a push
 * diff over live blob rows would otherwise prompt/drop). The
 * workspace-settings RLS below converges the same way, idempotent.
 */

export const SETTINGS_LAYOUTS_TRANSFORM_SQL = `
-- contract: blob columns drop in the same change that ships the
-- per-key/named-row readers and writers; the API object shape is
-- unchanged, and db:push runs this transform before the new server
-- serves, so no running version reads the old shape after it.
CREATE TABLE "user_settings_rows" (
\t"user_id" text NOT NULL,
\t"key" text NOT NULL,
\t"value" jsonb NOT NULL,
\t"schema_version" integer DEFAULT 1 NOT NULL,
\t"version" integer DEFAULT 1 NOT NULL,
\t"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
\tCONSTRAINT "user_settings_rows_user_id_key_pk" PRIMARY KEY("user_id","key"),
\tCONSTRAINT "user_settings_key_length" CHECK (length("key") <= 512),
\tCONSTRAINT "user_settings_schema_version_positive" CHECK ("schema_version" >= 1),
\tCONSTRAINT "user_settings_version_positive" CHECK ("version" >= 1),
\tCONSTRAINT "user_settings_value_size_cap" CHECK ("value" is null or pg_column_size("value") <= 1048576)
);
--> statement-breakpoint
INSERT INTO "user_settings_rows" ("user_id", "key", "value", "schema_version", "version", "updated_at")
SELECT s."user_id", entry."key", entry."value", s."schema_version", s."version", s."updated_at"
FROM "user_settings" s, jsonb_each(s."data") AS entry
WHERE jsonb_typeof(s."data") = 'object' AND entry."key" <> '__dockflow.settingsVersion';
--> statement-breakpoint
INSERT INTO "user_settings_rows" ("user_id", "key", "value", "schema_version", "version", "updated_at")
SELECT "user_id", '__dockflow.settingsVersion', to_jsonb("version"), "schema_version", "version", "updated_at"
FROM "user_settings";
--> statement-breakpoint
DROP TABLE "user_settings";
--> statement-breakpoint
ALTER TABLE "user_settings_rows" RENAME TO "user_settings";
--> statement-breakpoint
ALTER TABLE "user_settings" RENAME CONSTRAINT "user_settings_rows_user_id_key_pk" TO "user_settings_user_id_key_pk";
--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE TABLE "workspace_settings" (
\t"workspace_id" uuid NOT NULL,
\t"key" text NOT NULL,
\t"value" jsonb NOT NULL,
\t"schema_version" integer DEFAULT 1 NOT NULL,
\t"version" integer DEFAULT 1 NOT NULL,
\t"updated_by" text,
\t"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
\tCONSTRAINT "workspace_settings_workspace_id_key_pk" PRIMARY KEY("workspace_id","key"),
\tCONSTRAINT "workspace_settings_key_length" CHECK (length("key") <= 512),
\tCONSTRAINT "workspace_settings_schema_version_positive" CHECK ("schema_version" >= 1),
\tCONSTRAINT "workspace_settings_version_positive" CHECK ("version" >= 1),
\tCONSTRAINT "workspace_settings_value_size_cap" CHECK ("value" is null or pg_column_size("value") <= 1048576)
);
--> statement-breakpoint
ALTER TABLE "workspace_settings" ADD CONSTRAINT "workspace_settings_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workspace_settings" ADD CONSTRAINT "workspace_settings_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "workspace_settings_updated_by_idx" ON "workspace_settings" USING btree ("updated_by");
--> statement-breakpoint
ALTER TABLE "layouts" ADD COLUMN "id" uuid;
--> statement-breakpoint
ALTER TABLE "layouts" ADD COLUMN "name" text;
--> statement-breakpoint
ALTER TABLE "layouts" ADD COLUMN "state" jsonb;
--> statement-breakpoint
ALTER TABLE "layouts" ADD COLUMN "created_at" timestamp with time zone;
--> statement-breakpoint
UPDATE "layouts" SET
\t"id" = (
\t\tsubstr(hex, 1, 8) || '-' || substr(hex, 9, 4) || '-7' || substr(hex, 14, 3)
\t\t|| '-' || substr('89ab', 1 + floor(random() * 4)::int, 1) || substr(hex, 18, 3)
\t\t|| '-' || substr(hex, 21, 12)
\t)::uuid,
\t"name" = 'Default',
\t"state" = "data",
\t"created_at" = "updated_at"
FROM (
\tSELECT "user_id",
\t\tlpad(to_hex((extract(epoch from "updated_at") * 1000)::bigint), 12, '0')
\t\t\t|| substr(replace(gen_random_uuid()::text, '-', ''), 13, 20) AS hex
\tFROM "layouts"
) AS backfill
WHERE "layouts"."user_id" = backfill."user_id";
--> statement-breakpoint
ALTER TABLE "layouts" ALTER COLUMN "id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "layouts" ALTER COLUMN "name" SET DEFAULT 'Default';
--> statement-breakpoint
ALTER TABLE "layouts" ALTER COLUMN "name" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "layouts" ALTER COLUMN "state" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "layouts" ALTER COLUMN "created_at" SET DEFAULT now();
--> statement-breakpoint
ALTER TABLE "layouts" ALTER COLUMN "created_at" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "layouts" DROP CONSTRAINT "layouts_pkey";
--> statement-breakpoint
ALTER TABLE "layouts" ADD CONSTRAINT "layouts_pkey" PRIMARY KEY ("id");
--> statement-breakpoint
ALTER TABLE "layouts" DROP CONSTRAINT IF EXISTS "layouts_data_size_cap";
--> statement-breakpoint
ALTER TABLE "layouts" DROP COLUMN "data";
--> statement-breakpoint
ALTER TABLE "layouts" ADD CONSTRAINT "layouts_name_nonempty" CHECK (length(btrim("name")) > 0 and length("name") <= 120 and "name" = btrim("name"));
--> statement-breakpoint
ALTER TABLE "layouts" ADD CONSTRAINT "layouts_state_size_cap" CHECK ("state" is null or pg_column_size("state") <= 4194304);
--> statement-breakpoint
CREATE UNIQUE INDEX "layouts_user_name_lower_idx" ON "layouts" USING btree ("user_id", lower("name"));
`;

const PRINCIPAL = `nullif(current_setting('app.user_id', true), '')`;
const PIN =
  `((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null ` +
  `or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))`;
const MEMBER = `dockflow_private.has_workspace_role(workspace_id, ${PRINCIPAL}, null) and ${PIN}`;
const ADMIN = `dockflow_private.has_workspace_role(workspace_id, ${PRINCIPAL}, array['owner', 'admin']) and ${PIN}`;

export const WORKSPACE_SETTINGS_RLS_POLICIES: readonly string[] = [
  'workspace_settings_member_select',
  'workspace_settings_admin_all',
];

/**
 * Workspace-defaults RLS: members read, owner/admin write — the
 * `settings.workspaceGet`/`workspaceSave` authorization in Postgres,
 * expand phase (ENABLE without FORCE) like the tenant policies.
 */
export const WORKSPACE_SETTINGS_RLS_SQL = `
do $$
begin
if exists (select from pg_tables where schemaname = 'public' and tablename = 'workspace_settings') then
  execute 'alter table public.workspace_settings enable row level security';
  execute 'drop policy if exists workspace_settings_member_select on public.workspace_settings';
  execute format('create policy workspace_settings_member_select on public.workspace_settings as permissive for select to public using (%s)', $expr$${MEMBER}$expr$);
  execute 'drop policy if exists workspace_settings_admin_all on public.workspace_settings';
  execute format('create policy workspace_settings_admin_all on public.workspace_settings as permissive for all to public using (%s) with check (%s)', $expr$${ADMIN}$expr$, $expr$${ADMIN}$expr$);
end if;
end $$;
`;
