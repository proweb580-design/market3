-- AlterTable
ALTER TABLE "app"."support_tickets" ADD COLUMN     "photo_keys" TEXT[] DEFAULT ARRAY[]::TEXT[];
