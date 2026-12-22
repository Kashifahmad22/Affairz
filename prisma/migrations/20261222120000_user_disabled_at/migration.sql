-- Disable and re-enable accounts (S5): one nullable column, no default, no backfill.
-- On PostgreSQL 11 and later this changes only the table's description (no rewrite, no data change). Existing accounts stay enabled (NULL).
-- Code written before this migration ignores the column, so migration and code can be deployed in either order.
-- AlterTable
ALTER TABLE "User" ADD COLUMN "disabledAt" TIMESTAMP(3);
