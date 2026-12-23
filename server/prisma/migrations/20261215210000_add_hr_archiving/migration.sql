ALTER TABLE "Candidate" ADD COLUMN "archivedAt" TIMESTAMP(3);
ALTER TABLE "Vacancy" ADD COLUMN "archivedAt" TIMESTAMP(3);

CREATE INDEX "Candidate_archivedAt_stage_idx" ON "Candidate"("archivedAt", "stage");
CREATE INDEX "Vacancy_archivedAt_status_idx" ON "Vacancy"("archivedAt", "status");
