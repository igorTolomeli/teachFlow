-- CreateEnum
CREATE TYPE "payment_method" AS ENUM ('CASH', 'PIX', 'TRANSFER', 'CARD', 'OTHER');

-- CreateEnum
CREATE TYPE "payment_status" AS ENUM ('CONFIRMED', 'VOIDED');

-- CreateTable
CREATE TABLE "charges" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "description" VARCHAR(200) NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "due_date" DATE NOT NULL,
    "notes" VARCHAR(2000),
    "service_id" UUID,
    "class_id" UUID,
    "lesson_id" UUID,
    "canceled_at" TIMESTAMPTZ(3),
    "cancel_reason" VARCHAR(300),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "charges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "charge_id" UUID NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "paid_at" TIMESTAMPTZ(3) NOT NULL,
    "method" "payment_method" NOT NULL,
    "notes" VARCHAR(1000),
    "status" "payment_status" NOT NULL DEFAULT 'CONFIRMED',
    "voided_at" TIMESTAMPTZ(3),
    "void_reason" VARCHAR(300),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "charges_organization_id_student_id_idx" ON "charges"("organization_id", "student_id");

-- CreateIndex
CREATE INDEX "charges_organization_id_due_date_idx" ON "charges"("organization_id", "due_date");

-- CreateIndex
CREATE INDEX "payments_organization_id_charge_id_idx" ON "payments"("organization_id", "charge_id");

-- CreateIndex
CREATE INDEX "payments_charge_id_created_at_idx" ON "payments"("charge_id", "created_at");

-- AddForeignKey
ALTER TABLE "charges" ADD CONSTRAINT "charges_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charges" ADD CONSTRAINT "charges_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charges" ADD CONSTRAINT "charges_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charges" ADD CONSTRAINT "charges_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charges" ADD CONSTRAINT "charges_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_charge_id_fkey" FOREIGN KEY ("charge_id") REFERENCES "charges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Integrity rules not expressible in the Prisma schema (Prisma Migrate leaves CHECK constraints untouched).
ALTER TABLE "charges" ADD CONSTRAINT "charges_amount_check" CHECK ("amount_cents" > 0);
ALTER TABLE "charges" ADD CONSTRAINT "charges_canceled_check" CHECK (
  ("canceled_at" IS NULL AND "cancel_reason" IS NULL) OR ("canceled_at" IS NOT NULL)
);

ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_check" CHECK ("amount_cents" > 0);
ALTER TABLE "payments" ADD CONSTRAINT "payments_voided_check" CHECK (
  ("status" = 'CONFIRMED' AND "voided_at" IS NULL AND "void_reason" IS NULL)
  OR ("status" = 'VOIDED' AND "voided_at" IS NOT NULL)
);
