-- CreateEnum
CREATE TYPE "LeadStatus" AS ENUM ('NEW', 'CONTACTED');

-- CreateEnum
CREATE TYPE "FlowStage" AS ENUM ('NOT_STARTED', 'LANGUAGE', 'QUESTIONS', 'DONE');


-- AlterTable
ALTER TABLE "Business" ADD COLUMN     "flowEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "flowSeeded" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "flowThankYou" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN     "flowAnswers" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "flowIndex" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "flowStage" "FlowStage" NOT NULL DEFAULT 'NOT_STARTED',
ADD COLUMN     "language" TEXT;

-- CreateTable
CREATE TABLE "FlowQuestion" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "text" JSONB NOT NULL,
    "options" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FlowQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "channel" "Channel" NOT NULL,
    "customerId" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "status" "LeadStatus" NOT NULL DEFAULT 'NEW',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FlowQuestion_businessId_position_idx" ON "FlowQuestion"("businessId", "position");

-- CreateIndex
CREATE INDEX "Lead_businessId_createdAt_idx" ON "Lead"("businessId", "createdAt");

-- AddForeignKey
ALTER TABLE "FlowQuestion" ADD CONSTRAINT "FlowQuestion_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
