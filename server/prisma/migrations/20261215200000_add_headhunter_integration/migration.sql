ALTER TABLE "Candidate"
ADD COLUMN "hhNegotiationId" TEXT,
ADD COLUMN "hhResumeId" TEXT,
ADD COLUMN "hhState" TEXT,
ADD COLUMN "hhUrl" TEXT,
ADD COLUMN "hhUpdatedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Candidate_hhNegotiationId_key" ON "Candidate"("hhNegotiationId");

ALTER TABLE "Vacancy"
ADD COLUMN "source" TEXT NOT NULL DEFAULT 'LOCAL',
ADD COLUMN "hhVacancyId" TEXT,
ADD COLUMN "hhUrl" TEXT,
ADD COLUMN "hhUpdatedAt" TIMESTAMP(3),
ADD COLUMN "hhSyncedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Vacancy_hhVacancyId_key" ON "Vacancy"("hhVacancyId");

CREATE TABLE "HeadHunterConnection" (
    "userId" TEXT NOT NULL,
    "employerId" TEXT NOT NULL,
    "employerName" TEXT NOT NULL,
    "managerName" TEXT NOT NULL,
    "accessTokenEncrypted" TEXT NOT NULL,
    "refreshTokenEncrypted" TEXT NOT NULL,
    "tokenExpiresAt" TIMESTAMP(3) NOT NULL,
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSyncedAt" TIMESTAMP(3),
    CONSTRAINT "HeadHunterConnection_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "HeadHunterConnection"
ADD CONSTRAINT "HeadHunterConnection_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
