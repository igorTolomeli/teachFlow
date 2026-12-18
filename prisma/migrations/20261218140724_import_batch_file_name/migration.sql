/*
  Warnings:

  - You are about to drop the column `fileName` on the `import_batches` table. All the data in the column will be lost.
  - Added the required column `file_name` to the `import_batches` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "import_batches" DROP COLUMN "fileName",
ADD COLUMN     "file_name" VARCHAR(200) NOT NULL;
