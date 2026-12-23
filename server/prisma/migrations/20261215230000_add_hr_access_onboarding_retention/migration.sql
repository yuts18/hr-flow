ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'HR_MANAGER';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'RECRUITER';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'DEPARTMENT_MANAGER';
CREATE TYPE "OnboardingStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'DONE');

ALTER TABLE "Candidate"
ADD COLUMN "retentionAt" TIMESTAMP(3),
ADD COLUMN "anonymizedAt" TIMESTAMP(3);

ALTER TABLE "HrActivity" DROP CONSTRAINT "HrActivity_actorId_fkey";
ALTER TABLE "HrActivity" ALTER COLUMN "actorId" DROP NOT NULL;
ALTER TABLE "HrActivity" ADD CONSTRAINT "HrActivity_actorId_fkey"
FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "OnboardingItem" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "OnboardingStatus" NOT NULL DEFAULT 'TODO',
    "dueDate" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "employeeId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OnboardingItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OnboardingItem_employeeId_status_dueDate_idx" ON "OnboardingItem"("employeeId", "status", "dueDate");
ALTER TABLE "OnboardingItem" ADD CONSTRAINT "OnboardingItem_employeeId_fkey"
FOREIGN KEY ("employeeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OnboardingItem" ADD CONSTRAINT "OnboardingItem_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "HrSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "candidateRetentionDays" INTEGER NOT NULL DEFAULT 365,
    "autoAnonymize" BOOLEAN NOT NULL DEFAULT false,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HrSettings_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "HrSettings" ADD CONSTRAINT "HrSettings_updatedById_fkey"
FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
INSERT INTO "HrSettings" ("id", "candidateRetentionDays", "autoAnonymize", "updatedAt")
VALUES ('default', 365, false, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
