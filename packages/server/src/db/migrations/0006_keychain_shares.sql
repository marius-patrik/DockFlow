CREATE TABLE "keychain_shares" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"item_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"type" text DEFAULT 'login' NOT NULL,
	"encrypted_payload" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"max_views" integer DEFAULT 0 NOT NULL,
	"view_count" integer DEFAULT 0 NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "keychain_shares_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "keychain_shares" ADD CONSTRAINT "keychain_shares_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "keychain_shares" ADD CONSTRAINT "keychain_shares_item_id_keychain_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."keychain_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "keychain_shares_user_idx" ON "keychain_shares" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "keychain_shares_item_idx" ON "keychain_shares" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "keychain_shares_expires_idx" ON "keychain_shares" USING btree ("expires_at");