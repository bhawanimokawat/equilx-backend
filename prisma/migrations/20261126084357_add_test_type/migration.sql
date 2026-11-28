-- CreateEnum
CREATE TYPE "TestType" AS ENUM ('PRACTICE', 'MOCK');

-- AlterTable
ALTER TABLE "Test" ADD COLUMN     "testType" "TestType" NOT NULL DEFAULT 'PRACTICE';
