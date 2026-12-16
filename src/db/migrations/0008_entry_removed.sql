ALTER TABLE "entry" ADD COLUMN "removed_at" timestamp with time zone;--> statement-breakpoint
-- Players whose details were already removed on request: take them out of the game too.
-- Only that admin action renames an entry to “Removed player”, and only it or the 90-day
-- clean-up sets person.deleted_at. The clean-up never renames, so both together mean a removal.
-- A paid entry is also withdrawn. An unpaid hold is left to run out by itself: “expired” was
-- added to the enum by a later ALTER, and Postgres won't use it in the same transaction as
-- that ALTER when a new database runs every migration at once.
UPDATE "entry" AS e
SET "removed_at" = p."deleted_at",
    "status" = CASE WHEN e."status" = 'active' THEN 'withdrawn'::entry_status ELSE e."status" END
FROM "person" AS p
WHERE p."id" = e."person_id"
  AND p."deleted_at" IS NOT NULL
  AND e."display_name" LIKE 'Removed player%';
