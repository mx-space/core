ALTER TABLE "notes" ADD COLUMN IF NOT EXISTS "announced_at" timestamp with time zone;--> statement-breakpoint
-- Every note already visible has been announced by the code it shipped with.
-- Only notes whose public time is still ahead stay null, so the scheduled
-- announcer picks them up when they come due.
UPDATE "notes" SET "announced_at" = COALESCE("public_at", "created_at") WHERE "announced_at" IS NULL AND ("public_at" IS NULL OR "public_at" <= now());
