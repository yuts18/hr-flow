import express from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import roleMiddleware from '../middleware/roleMiddleware.js';
import {
    RECRUITMENT_ROLES,
    TEAM_VIEW_ROLES,
    HR_SETTINGS_ROLES,
} from '../utils/hrPermissions.js';
import {
    getHrDashboard,
    getHrReports,
    getCandidates,
    getCandidateHistory,
    createCandidate,
    updateCandidate,
    deleteCandidate,
    getVacancies,
    createVacancy,
    updateVacancy,
    deleteVacancy,
    getInterviews,
    createInterview,
    updateInterview,
    deleteInterview,
    getTimeOffRequests,
    createTimeOffRequest,
    reviewTimeOffRequest,
} from '../controllers/hrController.js';
import {
    getHrCalendar,
    getOnboardingItems,
    createOnboardingItem,
    updateOnboardingItem,
    deleteOnboardingItem,
    getHrSettings,
    updateHrSettings,
    runCandidateRetention,
    exportHrData,
    getOnboardingTemplates,
    createOnboardingTemplate,
    updateOnboardingTemplate,
    deleteOnboardingTemplate,
    createOnboardingTemplateItem,
    updateOnboardingTemplateItem,
    deleteOnboardingTemplateItem,
} from '../controllers/hrExtendedController.js';

const router = express.Router();
const hrOnly = [authMiddleware, roleMiddleware(...RECRUITMENT_ROLES)];

router.get('/dashboard', authMiddleware, getHrDashboard);
router.get('/reports', authMiddleware, getHrReports);
router.get('/calendar', authMiddleware, getHrCalendar);
router.get('/export/:dataset', authMiddleware, exportHrData);

router.get('/onboarding', authMiddleware, getOnboardingItems);
router.post('/onboarding', authMiddleware, roleMiddleware('ADMIN', 'HR_MANAGER', 'DEPARTMENT_MANAGER'), createOnboardingItem);
router.patch('/onboarding/:id', authMiddleware, roleMiddleware(...TEAM_VIEW_ROLES, 'EMPLOYEE'), updateOnboardingItem);
router.delete('/onboarding/:id', authMiddleware, roleMiddleware('ADMIN', 'HR_MANAGER', 'DEPARTMENT_MANAGER'), deleteOnboardingItem);
router.get('/onboarding/templates', authMiddleware, roleMiddleware('ADMIN', 'HR_MANAGER'), getOnboardingTemplates);
router.post('/onboarding/templates', authMiddleware, roleMiddleware('ADMIN', 'HR_MANAGER'), createOnboardingTemplate);
router.patch('/onboarding/templates/:id', authMiddleware, roleMiddleware('ADMIN', 'HR_MANAGER'), updateOnboardingTemplate);
router.delete('/onboarding/templates/:id', authMiddleware, roleMiddleware('ADMIN', 'HR_MANAGER'), deleteOnboardingTemplate);
router.post('/onboarding/templates/:templateId/items', authMiddleware, roleMiddleware('ADMIN', 'HR_MANAGER'), createOnboardingTemplateItem);
router.patch('/onboarding/templates/:templateId/items/:itemId', authMiddleware, roleMiddleware('ADMIN', 'HR_MANAGER'), updateOnboardingTemplateItem);
router.delete('/onboarding/templates/:templateId/items/:itemId', authMiddleware, roleMiddleware('ADMIN', 'HR_MANAGER'), deleteOnboardingTemplateItem);

router.get('/settings', authMiddleware, roleMiddleware(...HR_SETTINGS_ROLES), getHrSettings);
router.patch('/settings', authMiddleware, roleMiddleware(...HR_SETTINGS_ROLES), updateHrSettings);
router.post('/settings/run-retention', authMiddleware, roleMiddleware(...HR_SETTINGS_ROLES), runCandidateRetention);

router.get('/candidates', ...hrOnly, getCandidates);
router.get('/candidates/:id/history', ...hrOnly, getCandidateHistory);
router.post('/candidates', ...hrOnly, createCandidate);
router.patch('/candidates/:id', ...hrOnly, updateCandidate);
router.delete('/candidates/:id', ...hrOnly, deleteCandidate);

router.get('/vacancies', ...hrOnly, getVacancies);
router.post('/vacancies', ...hrOnly, createVacancy);
router.patch('/vacancies/:id', ...hrOnly, updateVacancy);
router.delete('/vacancies/:id', ...hrOnly, deleteVacancy);

router.get('/interviews', ...hrOnly, getInterviews);
router.post('/interviews', ...hrOnly, createInterview);
router.patch('/interviews/:id', ...hrOnly, updateInterview);
router.delete('/interviews/:id', ...hrOnly, deleteInterview);

router.get('/time-off', authMiddleware, getTimeOffRequests);
router.post('/time-off', authMiddleware, createTimeOffRequest);
router.patch('/time-off/:id', authMiddleware, roleMiddleware('ADMIN', 'HR_MANAGER', 'DEPARTMENT_MANAGER'), reviewTimeOffRequest);

export default router;
