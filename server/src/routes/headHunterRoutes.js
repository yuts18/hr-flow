import express from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import roleMiddleware from '../middleware/roleMiddleware.js';
import { RECRUITMENT_ROLES } from '../utils/hrPermissions.js';
import {
    clearPublicEmployer,
    getPublicHeadHunterStatus,
    getPublicVacancies,
    searchPublicEmployers,
    selectPublicEmployer,
    syncPublicHeadHunter,
} from '../controllers/headHunterPublicController.js';

const router = express.Router();
router.use(authMiddleware, roleMiddleware(...RECRUITMENT_ROLES));
router.get('/status', getPublicHeadHunterStatus);
router.get('/employers', searchPublicEmployers);
router.post('/company', selectPublicEmployer);
router.get('/vacancies', getPublicVacancies);
router.post('/sync', syncPublicHeadHunter);
router.delete('/company', clearPublicEmployer);

export default router;
