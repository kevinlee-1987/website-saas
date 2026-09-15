ALTER TABLE "AiCreditReservation" ADD COLUMN "taskId" TEXT;
CREATE INDEX "AiCreditReservation_taskId_idx" ON "AiCreditReservation"("taskId");
ALTER TABLE "AiGenerationTask" ADD COLUMN "executionId" TEXT;
