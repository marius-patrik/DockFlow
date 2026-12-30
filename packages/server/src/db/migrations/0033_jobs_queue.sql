-- Background job queue (database.md §1/§19/§21/§23, PLAN rows 7/8/16):
-- the last system table. Numbered 0033 after 0032_db_export_schedules
-- landed on dev first; snapshot grafted onto the 0032 snapshot.
-- The two nodes trash indexes ride along: they are in the Drizzle
-- schema but were missing from the 0026 snapshot (push-only drift),
-- IF NOT EXISTS because db:push may have created them already.
CREATE TABLE "jobs" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "jobs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"workspace_id" uuid,
	"user_id" text,
	"kind" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"priority" integer DEFAULT 0 NOT NULL,
	"run_at" timestamp with time zone DEFAULT now() NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 5 NOT NULL,
	"dedupe_key" text,
	"claimed_by" text,
	"claimed_at" timestamp with time zone,
	"lease_expires_at" timestamp with time zone,
	"last_error" text,
	"request_id" text,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"dead_lettered_at" timestamp with time zone,
	CONSTRAINT "jobs_kind_check" CHECK (length("jobs"."kind") between 1 and 128),
	CONSTRAINT "jobs_status_check" CHECK ("jobs"."status" in ('pending', 'running', 'completed', 'dead_letter')),
	CONSTRAINT "jobs_attempts_check" CHECK ("jobs"."attempts" >= 0 and "jobs"."max_attempts" >= 1),
	CONSTRAINT "jobs_dedupe_key_check" CHECK ("jobs"."dedupe_key" is null or length("jobs"."dedupe_key") between 1 and 255),
	CONSTRAINT "jobs_claim_consistent" CHECK (("jobs"."status" = 'running') = ("jobs"."claimed_by" is not null and "jobs"."lease_expires_at" is not null)),
	CONSTRAINT "jobs_completed_consistent" CHECK (("jobs"."status" = 'completed') = ("jobs"."completed_at" is not null)),
	CONSTRAINT "jobs_dead_letter_consistent" CHECK (("jobs"."status" = 'dead_letter') = ("jobs"."dead_lettered_at" is not null)),
	CONSTRAINT "jobs_schema_version_positive" CHECK ("jobs"."schema_version" >= 1),
	CONSTRAINT "jobs_payload_size_cap" CHECK ("jobs"."payload" is null or pg_column_size("jobs"."payload") <= 262144)
);
--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "jobs_workspace_idx" ON "jobs" USING btree ("workspace_id","status","run_at");--> statement-breakpoint
CREATE INDEX "jobs_user_idx" ON "jobs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "jobs_claim_idx" ON "jobs" USING btree ("run_at","priority") WHERE "jobs"."status" in ('pending', 'running');--> statement-breakpoint
CREATE UNIQUE INDEX "jobs_dedupe_active_idx" ON "jobs" USING btree ("dedupe_key") WHERE "jobs"."dedupe_key" is not null and "jobs"."status" in ('pending', 'running');--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_trashed_owner_deleted_idx" ON "nodes" USING btree ("owner_id","deleted_at") WHERE "nodes"."deleted_at" is not null;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_trash_purge_idx" ON "nodes" USING btree ("deleted_at","id") WHERE "nodes"."deleted_at" is not null;--> statement-breakpoint
CREATE TRIGGER jobs_set_updated_at BEFORE UPDATE ON "jobs" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
