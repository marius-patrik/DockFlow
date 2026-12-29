CREATE TABLE "host_capability_grants" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"host" text NOT NULL,
	"path_prefix" text NOT NULL,
	"access" text DEFAULT 'read' NOT NULL,
	"granted_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "host_capability_grants_access" CHECK ("host_capability_grants"."access" in ('read', 'write')),
	CONSTRAINT "host_capability_grants_host" CHECK (length(btrim("host_capability_grants"."host")) > 0),
	CONSTRAINT "host_capability_grants_path_prefix" CHECK ("host_capability_grants"."path_prefix" like '/%' or "host_capability_grants"."path_prefix" ~ '^[A-Za-z]:[\\/]')
);
--> statement-breakpoint
ALTER TABLE "host_capability_grants" ADD CONSTRAINT "host_capability_grants_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "host_capability_grants" ADD CONSTRAINT "host_capability_grants_granted_by_user_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "host_capability_grants_unique_idx" ON "host_capability_grants" USING btree ("user_id","host","path_prefix");--> statement-breakpoint
CREATE INDEX "host_capability_grants_user_idx" ON "host_capability_grants" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "host_capability_grants_granted_by_idx" ON "host_capability_grants" USING btree ("granted_by");