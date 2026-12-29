CREATE TABLE "outbox_deliveries" (
	"event_id" bigint NOT NULL,
	"consumer" text NOT NULL,
	"delivered_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "outbox_deliveries_event_id_consumer_pk" PRIMARY KEY("event_id","consumer"),
	CONSTRAINT "outbox_deliveries_consumer_nonempty" CHECK (length(trim("outbox_deliveries"."consumer")) > 0)
);
--> statement-breakpoint
ALTER TABLE "outbox_events" ADD COLUMN "status" text DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "outbox_events" ADD COLUMN "claimed_by" text;--> statement-breakpoint
ALTER TABLE "outbox_events" ADD COLUMN "claimed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "outbox_events" ADD COLUMN "lease_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "outbox_events" ADD COLUMN "next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "outbox_events" ADD COLUMN "last_error" text;--> statement-breakpoint
ALTER TABLE "outbox_events" ADD COLUMN "dead_lettered_at" timestamp with time zone;--> statement-breakpoint
-- Backfill honest status for rows delivered before the relay existed,
-- so the consistency checks below hold on existing data.
UPDATE "outbox_events" SET "status" = 'delivered' WHERE "delivered_at" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "outbox_deliveries" ADD CONSTRAINT "outbox_deliveries_event_id_outbox_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."outbox_events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "outbox_deliveries_consumer_idx" ON "outbox_deliveries" USING btree ("consumer","delivered_at");--> statement-breakpoint
CREATE INDEX "outbox_events_claim_idx" ON "outbox_events" USING btree ("next_attempt_at","created_at") WHERE "outbox_events"."status" in ('pending', 'claimed');--> statement-breakpoint
ALTER TABLE "outbox_events" ADD CONSTRAINT "outbox_events_status" CHECK ("outbox_events"."status" in ('pending', 'claimed', 'delivered', 'dead_letter'));--> statement-breakpoint
ALTER TABLE "outbox_events" ADD CONSTRAINT "outbox_events_delivered_consistent" CHECK (("outbox_events"."status" = 'delivered') = ("outbox_events"."delivered_at" is not null));--> statement-breakpoint
ALTER TABLE "outbox_events" ADD CONSTRAINT "outbox_events_dead_letter_consistent" CHECK (("outbox_events"."status" = 'dead_letter') = ("outbox_events"."dead_lettered_at" is not null));--> statement-breakpoint
ALTER TABLE "outbox_events" ADD CONSTRAINT "outbox_events_claim_consistent" CHECK (("outbox_events"."status" = 'claimed') = ("outbox_events"."claimed_by" is not null and "outbox_events"."lease_expires_at" is not null));--> statement-breakpoint
-- Relay tables are internal: the app role gets DML on the new ledger,
-- the panel role gets nothing (canonical list in internal-tables.ts;
-- conditional so single-role installs deploy unchanged).
do $$
begin
  if exists (select from pg_roles where rolname = 'dockflow_app') then
    grant select, insert, update, delete on table public.outbox_deliveries to "dockflow_app";
  end if;
  if exists (select from pg_roles where rolname = 'dockflow_panel') then
    revoke all on table public.audit_events, public.outbox_events, public.outbox_deliveries from "dockflow_panel";
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow outbox relay: role grants skipped (insufficient privilege); host provisioning required (db:roles)';
end $$;