-- OAuth 2.1 authorization-server state for MCP/API access
-- (database.md §22): dynamically registered public clients,
-- user-consented grants bound to one workspace with a mint-time
-- workspace_role snapshot, single-use PKCE authorization codes,
-- rotating refresh tokens with reuse detection. Access tokens are
-- short-lived mcp_tokens rows linked by oauth_grant_id. Only
-- SHA-256 hashes of codes/refresh tokens are stored. Expand-only:
-- new tables + one nullable column; previous app ignores both.
CREATE TABLE "oauth_clients" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"redirect_uris" text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "oauth_clients_name_nonempty" CHECK (length(trim("oauth_clients"."name")) > 0),
	CONSTRAINT "oauth_clients_redirects_nonempty" CHECK (cardinality("oauth_clients"."redirect_uris") > 0)
);
--> statement-breakpoint
CREATE TABLE "oauth_grants" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"client_id" text NOT NULL,
	"workspace_id" uuid NOT NULL,
	"scopes" text[] NOT NULL,
	"workspace_role" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "oauth_grants_workspace_role" CHECK ("oauth_grants"."workspace_role" in ('owner','admin','member')),
	CONSTRAINT "oauth_grants_scopes_subset" CHECK (cardinality("oauth_grants"."scopes") > 0 and "oauth_grants"."scopes" <@ array['read','write','delete']::text[])
);
--> statement-breakpoint
CREATE TABLE "oauth_authorization_codes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code_hash" text NOT NULL,
	"user_id" text NOT NULL,
	"client_id" text NOT NULL,
	"workspace_id" uuid NOT NULL,
	"scopes" text[] NOT NULL,
	"redirect_uri" text NOT NULL,
	"code_challenge" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "oauth_codes_hash_sha256" CHECK ("oauth_authorization_codes"."code_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "oauth_codes_scopes_subset" CHECK (cardinality("oauth_authorization_codes"."scopes") > 0 and "oauth_authorization_codes"."scopes" <@ array['read','write','delete']::text[]),
	CONSTRAINT "oauth_codes_expiry" CHECK ("oauth_authorization_codes"."expires_at" > "oauth_authorization_codes"."created_at")
);
--> statement-breakpoint
CREATE TABLE "oauth_refresh_tokens" (
	"id" uuid PRIMARY KEY NOT NULL,
	"grant_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "oauth_refresh_hash_sha256" CHECK ("oauth_refresh_tokens"."token_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "oauth_refresh_expiry" CHECK ("oauth_refresh_tokens"."expires_at" > "oauth_refresh_tokens"."created_at")
);
--> statement-breakpoint
ALTER TABLE "oauth_grants" ADD CONSTRAINT "oauth_grants_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_grants" ADD CONSTRAINT "oauth_grants_client_id_oauth_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."oauth_clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_grants" ADD CONSTRAINT "oauth_grants_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_authorization_codes" ADD CONSTRAINT "oauth_authorization_codes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_authorization_codes" ADD CONSTRAINT "oauth_authorization_codes_client_id_oauth_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."oauth_clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_authorization_codes" ADD CONSTRAINT "oauth_authorization_codes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_refresh_tokens" ADD CONSTRAINT "oauth_refresh_tokens_grant_id_oauth_grants_id_fk" FOREIGN KEY ("grant_id") REFERENCES "public"."oauth_grants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "oauth_grants_user_idx" ON "oauth_grants" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "oauth_grants_workspace_idx" ON "oauth_grants" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "oauth_grants_client_idx" ON "oauth_grants" USING btree ("client_id");--> statement-breakpoint
CREATE UNIQUE INDEX "oauth_codes_hash_idx" ON "oauth_authorization_codes" USING btree ("code_hash");--> statement-breakpoint
CREATE INDEX "oauth_codes_user_idx" ON "oauth_authorization_codes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "oauth_codes_client_idx" ON "oauth_authorization_codes" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "oauth_codes_workspace_idx" ON "oauth_authorization_codes" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "oauth_refresh_hash_idx" ON "oauth_refresh_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "oauth_refresh_grant_idx" ON "oauth_refresh_tokens" USING btree ("grant_id","created_at");--> statement-breakpoint
ALTER TABLE "mcp_tokens" ADD COLUMN "oauth_grant_id" uuid;--> statement-breakpoint
ALTER TABLE "mcp_tokens" ADD CONSTRAINT "mcp_tokens_oauth_grant_id_oauth_grants_id_fk" FOREIGN KEY ("oauth_grant_id") REFERENCES "public"."oauth_grants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mcp_tokens_oauth_grant_idx" ON "mcp_tokens" USING btree ("oauth_grant_id");--> statement-breakpoint
-- Tenant RLS (expand phase, as migration 0040): grants/codes carry
-- workspace_id and get the membership policy; clients are global
-- public registrations and refresh tokens inherit through their
-- grant, so both enable RLS with no permissive policy for the app
-- role until the host role flip wires per-transaction GUCs.
do $$
declare
  t text;
begin
  foreach t in array array['oauth_grants', 'oauth_authorization_codes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_tenant_member_all', t);
    execute format(
      'create policy %I on public.%I as permissive for all to public using (%s) with check (%s)',
      t || '_tenant_member_all', t, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
  end loop;
  alter table public.oauth_clients enable row level security;
  alter table public.oauth_refresh_tokens enable row level security;
end $$;
