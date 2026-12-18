-- CreateEnum
CREATE TYPE "active_status" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "service_format" AS ENUM ('INDIVIDUAL', 'GROUP');

-- CreateEnum
CREATE TYPE "class_status" AS ENUM ('ACTIVE', 'INACTIVE', 'ENDED');

-- CreateEnum
CREATE TYPE "enrollment_status" AS ENUM ('ACTIVE', 'ENDED');

-- CreateEnum
CREATE TYPE "lesson_status" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELED');

-- CreateEnum
CREATE TYPE "participant_status" AS ENUM ('BOOKED', 'CANCELED');

-- CreateEnum
CREATE TYPE "attendance_status" AS ENUM ('PRESENT', 'ABSENT', 'EXCUSED');

-- CreateTable
CREATE TABLE "students" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "phone" VARCHAR(16) NOT NULL,
    "email" VARCHAR(254),
    "birth_date" DATE,
    "notes" VARCHAR(2000),
    "status" "active_status" NOT NULL DEFAULT 'ACTIVE',
    "deactivated_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "modalities" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "normalized_name" VARCHAR(80) NOT NULL,
    "description" VARCHAR(500),
    "status" "active_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "modalities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "services" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "modality_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "normalized_name" VARCHAR(80) NOT NULL,
    "description" VARCHAR(500),
    "format" "service_format" NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "capacity" INTEGER NOT NULL,
    "price_cents" INTEGER NOT NULL,
    "status" "active_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "locations" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "normalized_name" VARCHAR(80) NOT NULL,
    "address" VARCHAR(300),
    "notes" VARCHAR(1000),
    "allows_concurrent_lessons" BOOLEAN NOT NULL DEFAULT false,
    "status" "active_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "classes" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(1000),
    "modality_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "teacher_membership_id" UUID NOT NULL,
    "capacity" INTEGER NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "status" "class_status" NOT NULL DEFAULT 'ACTIVE',
    "generated_until" DATE,
    "ended_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_schedules" (
    "id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "start_minute" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_enrollments" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "status" "enrollment_status" NOT NULL DEFAULT 'ACTIVE',
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "active_flag" BOOLEAN DEFAULT true,
    "ended_at" TIMESTAMPTZ(3),
    "end_reason" VARCHAR(200),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "class_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lessons" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "class_id" UUID,
    "service_id" UUID NOT NULL,
    "modality_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "teacher_membership_id" UUID NOT NULL,
    "format" "service_format" NOT NULL,
    "capacity" INTEGER NOT NULL,
    "title" VARCHAR(120),
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "occurrence_starts_at" TIMESTAMPTZ(3),
    "manually_modified" BOOLEAN NOT NULL DEFAULT false,
    "status" "lesson_status" NOT NULL DEFAULT 'SCHEDULED',
    "notes" VARCHAR(2000),
    "makeup_for_lesson_id" UUID,
    "canceled_at" TIMESTAMPTZ(3),
    "cancel_reason" VARCHAR(300),
    "completed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "lessons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_participants" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "enrollment_id" UUID,
    "status" "participant_status" NOT NULL DEFAULT 'BOOKED',
    "attendance" "attendance_status",
    "attendance_recorded_at" TIMESTAMPTZ(3),
    "canceled_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "lesson_participants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "students_organization_id_status_name_idx" ON "students"("organization_id", "status", "name");

-- CreateIndex
CREATE UNIQUE INDEX "students_organization_id_phone_key" ON "students"("organization_id", "phone");

-- CreateIndex
CREATE INDEX "modalities_organization_id_status_idx" ON "modalities"("organization_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "modalities_organization_id_normalized_name_key" ON "modalities"("organization_id", "normalized_name");

-- CreateIndex
CREATE INDEX "services_organization_id_status_idx" ON "services"("organization_id", "status");

-- CreateIndex
CREATE INDEX "services_modality_id_idx" ON "services"("modality_id");

-- CreateIndex
CREATE UNIQUE INDEX "services_organization_id_modality_id_normalized_name_key" ON "services"("organization_id", "modality_id", "normalized_name");

-- CreateIndex
CREATE INDEX "locations_organization_id_status_idx" ON "locations"("organization_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "locations_organization_id_normalized_name_key" ON "locations"("organization_id", "normalized_name");

-- CreateIndex
CREATE INDEX "classes_organization_id_status_idx" ON "classes"("organization_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "class_schedules_class_id_weekday_start_minute_key" ON "class_schedules"("class_id", "weekday", "start_minute");

-- CreateIndex
CREATE INDEX "class_enrollments_organization_id_student_id_idx" ON "class_enrollments"("organization_id", "student_id");

-- CreateIndex
CREATE INDEX "class_enrollments_class_id_status_idx" ON "class_enrollments"("class_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "class_enrollments_class_id_student_id_active_flag_key" ON "class_enrollments"("class_id", "student_id", "active_flag");

-- CreateIndex
CREATE INDEX "lessons_organization_id_starts_at_idx" ON "lessons"("organization_id", "starts_at");

-- CreateIndex
CREATE INDEX "lessons_teacher_membership_id_starts_at_idx" ON "lessons"("teacher_membership_id", "starts_at");

-- CreateIndex
CREATE INDEX "lessons_location_id_starts_at_idx" ON "lessons"("location_id", "starts_at");

-- CreateIndex
CREATE INDEX "lessons_class_id_starts_at_idx" ON "lessons"("class_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "lessons_class_id_occurrence_starts_at_key" ON "lessons"("class_id", "occurrence_starts_at");

-- CreateIndex
CREATE INDEX "lesson_participants_organization_id_student_id_idx" ON "lesson_participants"("organization_id", "student_id");

-- CreateIndex
CREATE INDEX "lesson_participants_student_id_status_idx" ON "lesson_participants"("student_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_participants_lesson_id_student_id_key" ON "lesson_participants"("lesson_id", "student_id");

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "modalities" ADD CONSTRAINT "modalities_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "services" ADD CONSTRAINT "services_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "services" ADD CONSTRAINT "services_modality_id_fkey" FOREIGN KEY ("modality_id") REFERENCES "modalities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "locations" ADD CONSTRAINT "locations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_modality_id_fkey" FOREIGN KEY ("modality_id") REFERENCES "modalities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_teacher_membership_id_fkey" FOREIGN KEY ("teacher_membership_id") REFERENCES "organization_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_schedules" ADD CONSTRAINT "class_schedules_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_enrollments" ADD CONSTRAINT "class_enrollments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_enrollments" ADD CONSTRAINT "class_enrollments_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_enrollments" ADD CONSTRAINT "class_enrollments_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_modality_id_fkey" FOREIGN KEY ("modality_id") REFERENCES "modalities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_teacher_membership_id_fkey" FOREIGN KEY ("teacher_membership_id") REFERENCES "organization_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_makeup_for_lesson_id_fkey" FOREIGN KEY ("makeup_for_lesson_id") REFERENCES "lessons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_participants" ADD CONSTRAINT "lesson_participants_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_participants" ADD CONSTRAINT "lesson_participants_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_participants" ADD CONSTRAINT "lesson_participants_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_participants" ADD CONSTRAINT "lesson_participants_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "class_enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Integrity rules not expressible in the Prisma schema (Prisma Migrate leaves CHECK constraints untouched).
ALTER TABLE "services" ADD CONSTRAINT "services_duration_check" CHECK ("duration_minutes" BETWEEN 5 AND 1440);
ALTER TABLE "services" ADD CONSTRAINT "services_capacity_check" CHECK ("capacity" BETWEEN 1 AND 500);
ALTER TABLE "services" ADD CONSTRAINT "services_individual_capacity_check" CHECK ("format" <> 'INDIVIDUAL' OR "capacity" = 1);
ALTER TABLE "services" ADD CONSTRAINT "services_price_check" CHECK ("price_cents" >= 0);

ALTER TABLE "classes" ADD CONSTRAINT "classes_capacity_check" CHECK ("capacity" BETWEEN 1 AND 500);
ALTER TABLE "classes" ADD CONSTRAINT "classes_duration_check" CHECK ("duration_minutes" BETWEEN 5 AND 1440);
ALTER TABLE "classes" ADD CONSTRAINT "classes_dates_check" CHECK ("end_date" IS NULL OR "end_date" >= "start_date");

ALTER TABLE "class_schedules" ADD CONSTRAINT "class_schedules_weekday_check" CHECK ("weekday" BETWEEN 0 AND 6);
ALTER TABLE "class_schedules" ADD CONSTRAINT "class_schedules_start_minute_check" CHECK ("start_minute" BETWEEN 0 AND 1439);

ALTER TABLE "class_enrollments" ADD CONSTRAINT "class_enrollments_active_flag_check" CHECK (
  ("status" = 'ACTIVE' AND "active_flag" IS TRUE) OR ("status" = 'ENDED' AND "active_flag" IS NULL)
);
ALTER TABLE "class_enrollments" ADD CONSTRAINT "class_enrollments_dates_check" CHECK ("end_date" IS NULL OR "end_date" >= "start_date");

ALTER TABLE "lessons" ADD CONSTRAINT "lessons_time_range_check" CHECK ("ends_at" > "starts_at");
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_capacity_check" CHECK ("capacity" BETWEEN 1 AND 500);
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_individual_capacity_check" CHECK ("format" <> 'INDIVIDUAL' OR "capacity" = 1);
