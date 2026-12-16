-- CreateEnum
CREATE TYPE "Delivery" AS ENUM ('NONE', 'PENDING', 'SENT', 'FAILED');


-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "delivery" "Delivery" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "deliveryError" TEXT,
ADD COLUMN     "handledAt" TIMESTAMP(3);
