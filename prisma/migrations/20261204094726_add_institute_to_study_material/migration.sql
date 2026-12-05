-- AlterTable
ALTER TABLE "StudyMaterial" ADD COLUMN     "instituteId" UUID;

-- CreateIndex
CREATE INDEX "StudyMaterial_instituteId_status_createdAt_idx" ON "StudyMaterial"("instituteId", "status", "createdAt");

-- AddForeignKey
ALTER TABLE "StudyMaterial" ADD CONSTRAINT "StudyMaterial_instituteId_fkey" FOREIGN KEY ("instituteId") REFERENCES "Institute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
