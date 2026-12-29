CREATE TABLE "plugin_scope_state" (
	"id" uuid PRIMARY KEY NOT NULL,
	"scope" text NOT NULL,
	"account_id" text,
	"data" jsonb NOT NULL,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plugin_scope_state_scope" CHECK ("plugin_scope_state"."scope" in ('install', 'account')),
	CONSTRAINT "plugin_scope_state_account_presence" CHECK (("plugin_scope_state"."scope" = 'install') = ("plugin_scope_state"."account_id" is null)),
	CONSTRAINT "plugin_scope_state_schema_version_positive" CHECK ("plugin_scope_state"."schema_version" >= 1),
	CONSTRAINT "plugin_scope_state_data_size_cap" CHECK ("plugin_scope_state"."data" is null or pg_column_size("plugin_scope_state"."data") <= 262144)
);
--> statement-breakpoint
ALTER TABLE "plugin_scope_state" ADD CONSTRAINT "plugin_scope_state_account_id_user_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "plugin_scope_state_install_idx" ON "plugin_scope_state" USING btree ("scope") WHERE "plugin_scope_state"."scope" = 'install';--> statement-breakpoint
CREATE UNIQUE INDEX "plugin_scope_state_account_idx" ON "plugin_scope_state" USING btree ("account_id") WHERE "plugin_scope_state"."scope" = 'account';
--> statement-breakpoint
CREATE TRIGGER plugin_scope_state_set_updated_at BEFORE UPDATE ON "plugin_scope_state" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
