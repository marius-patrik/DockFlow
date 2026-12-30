-- contract: idempotency_keys gains workspace scoping (database.md
-- system tables: workspace_id on audit/outbox/jobs landed, this was
-- the remainder). The primary key moves from (actor_id, key) to
-- (workspace_id, actor_id, key) and workspace_id is literal NOT
-- NULL: the claim writer in this same release always supplies it
-- (both surfaces resolve the actor's personal workspace), and a
-- previous-version writer omitting it fails closed on NOT NULL
-- instead of storing an unscoped claim. Existing rows backfill to
-- each actor's personal workspace; rows whose actor is not a user
-- (no personal workspace can exist) are orphaned replay cache that
-- no signed-in actor can ever replay, so they are deleted rather
-- than blocking the contract. Workspace deletion cascades.
ALTER TABLE "idempotency_keys" ADD COLUMN IF NOT EXISTS "workspace_id" uuid DEFAULT NULL;--> statement-breakpoint
insert into workspaces (id, owner_id, name, slug, kind)
select gen_random_uuid(), u.id, 'Personal',
  case when exists (
    select 1 from workspaces w where w.owner_id = u.id and w.slug = 'personal'
  ) then 'personal-' || substr(md5(u.id), 1, 8) else 'personal' end,
  'personal'
from "user" u
where not exists (
  select 1 from workspaces w
  where w.owner_id = u.id and w.kind = 'personal' and w.deleted_at is null
)
on conflict do nothing;--> statement-breakpoint
insert into workspace_members (workspace_id, user_id, role)
select w.id, w.owner_id, 'owner' from workspaces w
where w.kind = 'personal' and w.deleted_at is null
on conflict do nothing;--> statement-breakpoint
update idempotency_keys set workspace_id = w.id from workspaces w
where w.owner_id = idempotency_keys.actor_id and w.kind = 'personal'
and w.deleted_at is null and idempotency_keys.workspace_id is null;--> statement-breakpoint
delete from idempotency_keys where workspace_id is null;--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'idempotency_keys_workspace_id_workspaces_id_fk') THEN ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action; END IF; END $$;--> statement-breakpoint
ALTER TABLE "idempotency_keys" DROP CONSTRAINT IF EXISTS "idempotency_keys_actor_id_key_pk";--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'idempotency_keys_workspace_id_actor_id_key_pk') THEN ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_workspace_id_actor_id_key_pk" PRIMARY KEY ("workspace_id","actor_id","key"); END IF; END $$;--> statement-breakpoint
ALTER TABLE "idempotency_keys" ALTER COLUMN "workspace_id" SET DEFAULT NULL;--> statement-breakpoint
ALTER TABLE "idempotency_keys" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idempotency_keys_workspace_idx" ON "idempotency_keys" USING btree ("workspace_id","actor_id");
