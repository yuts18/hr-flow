import express from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import roleMiddleware from '../middleware/roleMiddleware.js';
import {
    createTask,
    getTasks,
    getTaskById,
    updateTask,
    deleteTask,
    claimTask,
} from '../controllers/taskController.js';
import { createTaskComment } from '../controllers/commentController.js';
import { uploadTaskAttachment, downloadTaskAttachment } from '../controllers/attachmentController.js';
const router = express.Router();

router.post('/', authMiddleware, roleMiddleware('ADMIN'), createTask);
router.get('/', authMiddleware, getTasks);
router.get('/attachments/:attachmentId/download', authMiddleware, downloadTaskAttachment);
router.post('/:id/attachments', authMiddleware, uploadTaskAttachment);
router.get('/:id', authMiddleware, getTaskById);
router.patch('/:id/claim', authMiddleware, claimTask);
router.post('/:id/comments', authMiddleware, createTaskComment);
router.put('/:id', authMiddleware, updateTask);
router.delete('/:id', authMiddleware, roleMiddleware('ADMIN'), deleteTask);

export default router;
