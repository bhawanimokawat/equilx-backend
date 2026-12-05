-- AlterTable
ALTER TABLE "StudyMaterial" ADD COLUMN     "createdByUserId" UUID;

-- CreateIndex
CREATE INDEX "StudyMaterial_createdByUserId_idx" ON "StudyMaterial"("createdByUserId");

-- AddForeignKey
ALTER TABLE "StudyMaterial" ADD CONSTRAINT "StudyMaterial_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
