CREATE TABLE "workspace_invites" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"email" text,
	"role" text DEFAULT 'member' NOT NULL,
	"token_hash" text NOT NULL,
	"created_by" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"accepted_by" text,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_invites_role" CHECK ("workspace_invites"."role" in ('admin', 'member')),
	CONSTRAINT "workspace_invites_token_hash" CHECK ("workspace_invites"."token_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "workspace_invites_email" CHECK ("workspace_invites"."email" is null or ("workspace_invites"."email" = lower("workspace_invites"."email") and position('@' in "workspace_invites"."email") > 1)),
	CONSTRAINT "workspace_invites_expiry" CHECK ("workspace_invites"."expires_at" > "workspace_invites"."created_at")
);
--> statement-breakpoint
ALTER TABLE "workspace_invites" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "role" text DEFAULT 'member' NOT NULL;--> statement-breakpoint
ALTER TABLE "workspace_invites" ADD CONSTRAINT "workspace_invites_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_invites" ADD CONSTRAINT "workspace_invites_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_invites" ADD CONSTRAINT "workspace_invites_accepted_by_user_id_fk" FOREIGN KEY ("accepted_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_invites_token_hash_idx" ON "workspace_invites" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "workspace_invites_workspace_idx" ON "workspace_invites" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "workspace_invites_email_idx" ON "workspace_invites" USING btree ("email");--> statement-breakpoint
CREATE INDEX "workspace_invites_created_by_idx" ON "workspace_invites" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "workspace_invites_accepted_by_idx" ON "workspace_invites" USING btree ("accepted_by");--> statement-breakpoint
CREATE UNIQUE INDEX "user_email_lower_idx" ON "user" USING btree (lower("email"));--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_role_valid" CHECK ("user"."role" in ('owner', 'admin', 'member'));--> statement-breakpoint
CREATE POLICY "workspace_invites_admin_all" ON "workspace_invites" AS PERMISSIVE FOR ALL TO public USING (exists (
        select 1 from workspace_members m
        where m.workspace_id = "workspace_invites"."workspace_id"
          and m.user_id = nullif(current_setting('app.user_id', true), '')
          and m.role in ('owner', 'admin')
      )) WITH CHECK (exists (
        select 1 from workspace_members m
        where m.workspace_id = "workspace_invites"."workspace_id"
          and m.user_id = nullif(current_setting('app.user_id', true), '')
          and m.role in ('owner', 'admin')
      ));