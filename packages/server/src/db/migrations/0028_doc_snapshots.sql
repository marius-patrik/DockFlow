CREATE TABLE "doc_snapshots" (
	"id" uuid PRIMARY KEY NOT NULL,
	"node_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"upto_seq" bigint NOT NULL,
	"state" "bytea" NOT NULL,
	"content_hash" text NOT NULL,
	"plaintext" text DEFAULT '' NOT NULL,
	"compacted_updates" integer DEFAULT 0 NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "doc_snapshots_content_hash" CHECK ("doc_snapshots"."content_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "doc_snapshots_upto_positive" CHECK ("doc_snapshots"."upto_seq" >= 1),
	CONSTRAINT "doc_snapshots_compacted_nonnegative" CHECK ("doc_snapshots"."compacted_updates" >= 0),
	CONSTRAINT "doc_snapshots_size_cap" CHECK (pg_column_size("doc_snapshots"."state") <= 8388608)
);
--> statement-breakpoint
ALTER TABLE "doc_snapshots" ADD CONSTRAINT "doc_snapshots_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doc_snapshots" ADD CONSTRAINT "doc_snapshots_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doc_snapshots" ADD CONSTRAINT "doc_snapshots_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "doc_snapshots_node_upto_idx" ON "doc_snapshots" USING btree ("node_id","upto_seq");--> statement-breakpoint
CREATE INDEX "doc_snapshots_workspace_idx" ON "doc_snapshots" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "doc_snapshots_created_by_idx" ON "doc_snapshots" USING btree ("created_by");
--> statement-breakpoint
-- Append-only guard (packages/server/src/db/append-only-sql.ts):
-- snapshots are insert-only; actor nulling on erasure passes.
drop trigger if exists doc_snapshots_append_only on doc_snapshots;
--> statement-breakpoint
create trigger doc_snapshots_append_only before update or delete on doc_snapshots for each row execute function dockflow_append_only_guard('created_by');
