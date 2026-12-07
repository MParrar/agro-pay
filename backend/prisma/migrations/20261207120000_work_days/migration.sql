-- CreateEnum
CREATE TYPE "work_day_type" AS ENUM ('FULL_DAY', 'HALF_DAY', 'OVERTIME', 'PIECE');

-- CreateTable
CREATE TABLE "work_days" (
    "id" SERIAL NOT NULL,
    "workerId" INTEGER NOT NULL,
    "type" "work_day_type" NOT NULL,
    "hourlyRate" DOUBLE PRECISION,
    "hours" DOUBLE PRECISION,
    "total" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "work_days_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "work_days_createdAt_idx" ON "work_days"("createdAt");

-- CreateIndex
CREATE INDEX "work_days_workerId_idx" ON "work_days"("workerId");

-- AddForeignKey
ALTER TABLE "work_days" ADD CONSTRAINT "work_days_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "workers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

