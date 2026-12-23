DROP INDEX IF EXISTS "Candidate_hhResumeId_idx";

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
WHERE "hhResumeId" IS NOT NULL AND "source" = 'HeadHunter';

CREATE UNIQUE INDEX "Candidate_hhResumeId_key" ON "Candidate"("hhResumeId");
