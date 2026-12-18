-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "voided_by_membership_id" UUID;

-- CreateIndex
CREATE INDEX "payments_voided_by_membership_id_idx" ON "payments"("voided_by_membership_id");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_voided_by_membership_id_fkey" FOREIGN KEY ("voided_by_membership_id") REFERENCES "organization_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Integrity rules not expressible in the Prisma schema (Prisma Migrate leaves CHECK constraints untouched).
ALTER TABLE "payments" DROP CONSTRAINT "payments_voided_check";
ALTER TABLE "payments" ADD CONSTRAINT "payments_voided_check" CHECK (
  ("status" = 'CONFIRMED' AND "voided_at" IS NULL AND "void_reason" IS NULL AND "voided_by_membership_id" IS NULL)
  OR ("status" = 'VOIDED' AND "voided_at" IS NOT NULL AND "voided_by_membership_id" IS NOT NULL)
);
