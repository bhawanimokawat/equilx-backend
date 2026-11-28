-- AlterTable
ALTER TABLE "AssignmentCompletion" ADD COLUMN     "assignmentContentId" UUID;

-- CreateIndex
CREATE INDEX "AssignmentCompletion_assignmentContentId_idx" ON "AssignmentCompletion"("assignmentContentId");

-- AddForeignKey
ALTER TABLE "AssignmentCompletion" ADD CONSTRAINT "AssignmentCompletion_assignmentContentId_fkey" FOREIGN KEY ("assignmentContentId") REFERENCES "AssignmentContent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
