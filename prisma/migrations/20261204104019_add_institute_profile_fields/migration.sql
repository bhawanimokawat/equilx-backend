/*
  Warnings:

  - A unique constraint covering the columns `[code]` on the table `Institute` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "Institute" ADD COLUMN     "address" TEXT,
ADD COLUMN     "code" TEXT,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "email" TEXT,
ADD COLUMN     "logoUrl" TEXT,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "website" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Institute_code_key" ON "Institute"("code");
