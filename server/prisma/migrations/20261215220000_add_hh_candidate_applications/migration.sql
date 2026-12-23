DROP INDEX IF EXISTS "Candidate_hhNegotiationId_key";

CREATE TABLE "HHApplication" (
    "id" TEXT NOT NULL,
    "hhNegotiationId" TEXT NOT NULL,
    "hhResumeId" TEXT,
    "hhState" TEXT,
    "hhUrl" TEXT,
    "hhUpdatedAt" TIMESTAMP(3),
    "source" TEXT NOT NULL DEFAULT 'HEADHUNTER',
    "candidateId" TEXT NOT NULL,
    "vacancyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HHApplication_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HHApplication_hhNegotiationId_key" ON "HHApplication"("hhNegotiationId");
CREATE INDEX "HHApplication_candidateId_createdAt_idx" ON "HHApplication"("candidateId", "createdAt");
CREATE INDEX "HHApplication_vacancyId_createdAt_idx" ON "HHApplication"("vacancyId", "createdAt");
ALTER TABLE "HHApplication" ADD CONSTRAINT "HHApplication_candidateId_fkey"
FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HHApplication" ADD CONSTRAINT "HHApplication_vacancyId_fkey"
FOREIGN KEY ("vacancyId") REFERENCES "Vacancy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "HHApplication" (
    "id",
    "hhNegotiationId",
    "hhResumeId",
    "hhState",
    "hhUrl",
    "hhUpdatedAt",
    "source",
    "candidateId",
    "vacancyId",
    "createdAt",
    "updatedAt"
)
SELECT
    "id" || '-legacy-hh-application',
    "hhNegotiationId",
    "hhResumeId",
    "hhState",
    "hhUrl",
    "hhUpdatedAt",
    'HEADHUNTER',
    "id",
    "vacancyId",
    "createdAt",
    "updatedAt"
FROM "Candidate"
WHERE "hhNegotiationId" IS NOT NULL;

DO $$
DECLARE
    duplicate RECORD;
BEGIN
    FOR duplicate IN
        SELECT "id", "keeperId"
        FROM (
            SELECT
                "id",
                FIRST_VALUE("id") OVER (
                    PARTITION BY "hhResumeId"
                    ORDER BY ("archivedAt" IS NULL) DESC, "updatedAt" DESC, "createdAt" ASC, "id"
                ) AS "keeperId",
                ROW_NUMBER() OVER (
                    PARTITION BY "hhResumeId"
                    ORDER BY ("archivedAt" IS NULL) DESC, "updatedAt" DESC, "createdAt" ASC, "id"
                ) AS row_number
            FROM "Candidate"
            WHERE "hhResumeId" IS NOT NULL
        ) ranked
        WHERE row_number > 1
    LOOP
        UPDATE "HHApplication" SET "candidateId" = duplicate."keeperId"
        WHERE "candidateId" = duplicate."id";
        UPDATE "Interview" SET "candidateId" = duplicate."keeperId"
        WHERE "candidateId" = duplicate."id";
        UPDATE "HrActivity" SET "entityId" = duplicate."keeperId"
        WHERE "entityType" = 'CANDIDATE' AND "entityId" = duplicate."id";
        UPDATE "Candidate" keeper
        SET "notes" = concat_ws(E'\n\n', NULLIF(keeper."notes", ''), NULLIF(source."notes", ''))
        FROM "Candidate" source
        WHERE keeper."id" = duplicate."keeperId" AND source."id" = duplicate."id";
        DELETE FROM "Candidate" WHERE "id" = duplicate."id";
    END LOOP;
END $$;

UPDATE "Candidate"
SET "vacancyId" = NULL
WHERE "hhNegotiationId" IS NOT NULL;

ALTER TABLE "Candidate"
DROP COLUMN "hhNegotiationId",
DROP COLUMN "hhState",
DROP COLUMN "hhUrl",
DROP COLUMN "hhUpdatedAt";

CREATE UNIQUE INDEX "Candidate_hhResumeId_key" ON "Candidate"("hhResumeId");

