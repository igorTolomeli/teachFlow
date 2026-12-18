-- CreateEnum
CREATE TYPE "import_entity" AS ENUM ('STUDENT', 'MODALITY', 'SERVICE', 'CLASS', 'ENROLLMENT', 'CHARGE', 'PAYMENT');

-- CreateEnum
CREATE TYPE "import_batch_status" AS ENUM ('COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "import_batches" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "created_by_membership_id" UUID NOT NULL,
    "fileName" VARCHAR(200) NOT NULL,
    "content_hash" VARCHAR(64) NOT NULL,
    "status" "import_batch_status" NOT NULL,
    "report" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_keys" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "entity" "import_entity" NOT NULL,
    "external_key" VARCHAR(180) NOT NULL,
    "domain_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_keys_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "import_batches_organization_id_created_at_idx" ON "import_batches"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "import_keys_batch_id_idx" ON "import_keys"("batch_id");

-- CreateIndex
CREATE UNIQUE INDEX "import_keys_organization_id_entity_external_key_key" ON "import_keys"("organization_id", "entity", "external_key");

-- AddForeignKey
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "organization_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_keys" ADD CONSTRAINT "import_keys_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_keys" ADD CONSTRAINT "import_keys_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "import_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
