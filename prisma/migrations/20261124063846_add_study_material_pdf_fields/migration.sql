/*
  Warnings:

  - A unique constraint covering the columns `[fileKey]` on the table `StudyMaterial` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "StudyMaterial" ADD COLUMN     "allowDownload" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "fileKey" TEXT,
ADD COLUMN     "fileMimeType" TEXT,
ADD COLUMN     "fileName" TEXT,
ADD COLUMN     "fileSizeBytes" INTEGER,
ADD COLUMN     "fileUploadedAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "StudyMaterial_fileKey_key" ON "StudyMaterial"("fileKey");
