CREATE TABLE "db_export_schedules" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"workspace_id" uuid DEFAULT null,
	"connection_id" integer,
	"schema_name" text NOT NULL,
	"table_name" text NOT NULL,
	"format" text NOT NULL,
	"interval_hours" integer NOT NULL,
	"last_run_at" timestamp with time zone,
	"last_status" text,
	"last_error" text,
	"last_row_count" integer,
	"last_file_name" text,
	"last_blob_sha" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "db_export_schedules_workspace_id_not_null" CHECK ("db_export_schedules"."workspace_id" is not null),
	CONSTRAINT "db_export_schedules_format" CHECK ("db_export_schedules"."format" in ('csv', 'json')),
	CONSTRAINT "db_export_schedules_interval" CHECK ("db_export_schedules"."interval_hours" in (1, 24, 168)),
	CONSTRAINT "db_export_schedules_last_status" CHECK ("db_export_schedules"."last_status" is null or "db_export_schedules"."last_status" in ('ok', 'error', 'running'))
);
--> statement-breakpoint
ALTER TABLE "db_export_schedules" ADD CONSTRAINT "db_export_schedules_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "db_export_schedules" ADD CONSTRAINT "db_export_schedules_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "db_export_schedules" ADD CONSTRAINT "db_export_schedules_connection_id_db_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."db_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "db_export_schedules" ADD CONSTRAINT "db_export_schedules_last_blob_sha_blobs_sha256_fk" FOREIGN KEY ("last_blob_sha") REFERENCES "public"."blobs"("sha256") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "db_export_schedules_workspace_idx" ON "db_export_schedules" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "db_export_schedules_user_idx" ON "db_export_schedules" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "db_export_schedules_connection_idx" ON "db_export_schedules" USING btree ("connection_id");--> statement-breakpoint
CREATE INDEX "db_export_schedules_blob_idx" ON "db_export_schedules" USING btree ("last_blob_sha");--> statement-breakpoint
CREATE UNIQUE INDEX "db_export_schedules_unique_idx" ON "db_export_schedules" USING btree ("user_id","schema_name","table_name","format","connection_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_trashed_owner_deleted_idx" ON "nodes" USING btree ("owner_id","deleted_at") WHERE "nodes"."deleted_at" is not null;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_trash_purge_idx" ON "nodes" USING btree ("deleted_at","id") WHERE "nodes"."deleted_at" is not null;--> statement-breakpoint
CREATE TRIGGER db_export_schedules_set_updated_at BEFORE UPDATE ON "db_export_schedules" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();--> statement-breakpoint
drop trigger if exists db_export_schedules_stamp_workspace_id on db_export_schedules;
create trigger db_export_schedules_stamp_workspace_id before insert or update of workspace_id, user_id on db_export_schedules for each row execute function dockflow_private.stamp_workspace_id('user_id');
