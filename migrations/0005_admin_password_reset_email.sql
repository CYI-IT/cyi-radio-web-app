ALTER TABLE "admin_password_links"
  DROP CONSTRAINT "admin_password_links_pkey",
  DROP CONSTRAINT "admin_password_links_token_hash_unique",
  ADD PRIMARY KEY ("token_hash");--> statement-breakpoint
CREATE INDEX "admin_password_links_admin_idx" ON "admin_password_links" USING btree ("admin_id");--> statement-breakpoint
CREATE INDEX "admin_password_links_expiry_idx" ON "admin_password_links" USING btree ("expires_at");
