CREATE TABLE "HeadHunterPublicSelection" (
    "userId" TEXT NOT NULL,
    "employerId" TEXT NOT NULL,
    "employerName" TEXT NOT NULL,
    "employerUrl" TEXT,
    "selectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSyncedAt" TIMESTAMP(3),
    CONSTRAINT "HeadHunterPublicSelection_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "HeadHunterPublicSelection"
ADD CONSTRAINT "HeadHunterPublicSelection_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Vacancy" ADD COLUMN "hhEmployerId" TEXT;
CREATE INDEX "Vacancy_hhEmployerId_idx" ON "Vacancy"("hhEmployerId");
