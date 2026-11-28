/*
  Warnings:

  - A unique constraint covering the columns `[id,testVersionId]` on the table `TestModule` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "AttemptSource" AS ENUM ('SELF_SERVICE', 'ASSIGNMENT');

-- CreateEnum
CREATE TYPE "AssignmentContentScope" AS ENUM ('FULL_TEST', 'MODULE');

-- DropIndex
DROP INDEX "AssignmentContent_assignmentId_testVersionId_key";

-- AlterTable
ALTER TABLE "AssignmentContent" ADD COLUMN     "moduleId" UUID,
ADD COLUMN     "scope" "AssignmentContentScope" NOT NULL DEFAULT 'FULL_TEST';

-- AlterTable
ALTER TABLE "Attempt" ADD COLUMN     "source" "AttemptSource" NOT NULL DEFAULT 'SELF_SERVICE';

-- CreateIndex
CREATE INDEX "AssignmentContent_assignmentId_testVersionId_idx" ON "AssignmentContent"("assignmentId", "testVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "TestModule_id_testVersionId_key" ON "TestModule"("id", "testVersionId");

-- AddForeignKey
ALTER TABLE "AssignmentContent" ADD CONSTRAINT "AssignmentContent_moduleId_testVersionId_fkey" FOREIGN KEY ("moduleId", "testVersionId") REFERENCES "TestModule"("id", "testVersionId") ON DELETE RESTRICT ON UPDATE CASCADE;
