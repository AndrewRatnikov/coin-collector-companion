-- CreateEnum
CREATE TYPE "SubmissionSource" AS ENUM ('form', 'import');

-- AlterTable
ALTER TABLE "Coin" ADD COLUMN     "submissionSource" "SubmissionSource" NOT NULL DEFAULT 'form';

