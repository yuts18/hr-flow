import express from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import roleMiddleware from '../middleware/roleMiddleware.js';
import { createClient, getClients, getClientById, updateClient, deleteClient,} from '../controllers/clientController.js';

const router = express.Router();

router.post('/', authMiddleware, createClient);
router.get('/', authMiddleware, getClients);
router.get('/:id', authMiddleware, getClientById);
router.put('/:id', authMiddleware, roleMiddleware('ADMIN'), updateClient);
router.delete('/:id', authMiddleware, roleMiddleware('ADMIN'), deleteClient);
export default router;
