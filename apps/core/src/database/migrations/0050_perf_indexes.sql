CREATE INDEX CONCURRENTLY IF NOT EXISTS "search_documents_terms_gin_idx" ON "search_documents" USING gin ("terms");--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "comments_ref_root_idx" ON "comments" USING btree ("ref_id","pin" DESC,"created_at" DESC) WHERE ("parent_comment_id" IS NULL AND "is_deleted" = false);--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "comments_parent_created_idx" ON "comments" USING btree ("parent_comment_id","created_at") WHERE ("parent_comment_id" IS NOT NULL);--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "comments_state_deleted_created_idx" ON "comments" USING btree ("state","is_deleted","created_at" DESC);--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "comments_mail_idx" ON "comments" USING btree ("mail") WHERE ("mail" IS NOT NULL);--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "comments_ip_pattern_idx" ON "comments" USING btree ("ip" text_pattern_ops) WHERE ("ip" IS NOT NULL);--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "posts_published_read_count_idx" ON "posts" USING btree ("read_count" DESC) WHERE ("is_published" = true);--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "notes_scheduled_public_at_idx" ON "notes" USING btree ("public_at") WHERE ("public_at" IS NOT NULL);
