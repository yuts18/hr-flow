import express from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import roleMiddleware from '../middleware/roleMiddleware.js';
import { HR_MANAGEMENT_ROLES, TEAM_VIEW_ROLES } from '../utils/hrPermissions.js';
import {
    getEmployees,
    updateEmployeePosition,
    createEmployee,
    getMyProfile,
    updateMyProfile,
} from '../controllers/userController.js';

const router = express.Router();

router.get('/me', authMiddleware, getMyProfile);
router.patch('/me', authMiddleware, updateMyProfile);
router.get('/', authMiddleware, roleMiddleware(...TEAM_VIEW_ROLES), getEmployees);
router.post('/', authMiddleware, roleMiddleware(...HR_MANAGEMENT_ROLES), createEmployee);
router.patch('/:id/position', authMiddleware, roleMiddleware(...HR_MANAGEMENT_ROLES), updateEmployeePosition);

export default router;
