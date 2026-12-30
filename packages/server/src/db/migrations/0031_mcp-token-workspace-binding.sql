ALTER TABLE "mcp_tokens" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "mcp_tokens" ADD COLUMN "workspace_role" text;--> statement-breakpoint
ALTER TABLE "mcp_tokens" ADD CONSTRAINT "mcp_tokens_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mcp_tokens_workspace_idx" ON "mcp_tokens" USING btree ("workspace_id");--> statement-breakpoint
ALTER TABLE "mcp_tokens" ADD CONSTRAINT "mcp_tokens_workspace_binding_pair" CHECK (("mcp_tokens"."workspace_id" is null and "mcp_tokens"."workspace_role" is null) or ("mcp_tokens"."workspace_id" is not null and "mcp_tokens"."workspace_role" in ('owner','admin','member')));
