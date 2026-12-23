CREATE TABLE "OnboardingTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "targetRole" "Role",
    "department" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OnboardingTemplate_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OnboardingTemplate_active_isDefault_idx" ON "OnboardingTemplate"("active", "isDefault");
ALTER TABLE "OnboardingTemplate" ADD CONSTRAINT "OnboardingTemplate_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "OnboardingTemplateItem" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "daysAfterStart" INTEGER NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OnboardingTemplateItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OnboardingTemplateItem_templateId_sortOrder_idx" ON "OnboardingTemplateItem"("templateId", "sortOrder");
ALTER TABLE "OnboardingTemplateItem" ADD CONSTRAINT "OnboardingTemplateItem_templateId_fkey"
FOREIGN KEY ("templateId") REFERENCES "OnboardingTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OnboardingItem" ADD COLUMN "templateItemId" TEXT;
ALTER TABLE "OnboardingItem" ADD CONSTRAINT "OnboardingItem_templateItemId_fkey"
FOREIGN KEY ("templateItemId") REFERENCES "OnboardingTemplateItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "OnboardingTemplate" (
    "id", "name", "targetRole", "department", "isDefault", "active", "createdAt", "updatedAt"
) VALUES (
    '00000000-0000-4000-8000-000000000001',
    'Базовая адаптация',
    NULL,
    NULL,
    true,
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
);

INSERT INTO "OnboardingTemplateItem" (
    "id", "templateId", "title", "description", "daysAfterStart", "sortOrder", "createdAt", "updatedAt"
) VALUES
    ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'Познакомиться с командой', 'Встреча с руководителем и командой.', 0, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'Получить рабочие доступы', 'Проверить почту, рабочие инструменты и необходимые доступы.', 1, 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', 'Пройти вводный инструктаж', 'Изучить правила безопасности и внутренние политики компании.', 2, 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('10000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000001', 'Изучить продукт и процессы', 'Познакомиться с продуктом, командными ритуалами и рабочими процессами.', 5, 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('10000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000001', 'Встреча по итогам первой недели', 'Обсудить вопросы, цели и дальнейший план адаптации.', 7, 5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

