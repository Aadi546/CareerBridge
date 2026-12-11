import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { getProfile, updateProfile } from '../controllers/userController.js';

const router = Router();
router.use(authenticate, authorize('applicant', 'provider'));
router.get('/profile', getProfile);
router.put('/profile', updateProfile);
export default router;
