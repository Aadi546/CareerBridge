import express from 'express';
import cors from 'cors';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import { authenticate } from './middleware/authMiddleware.js';
import { authorize } from './middleware/roleMiddleware.js';
import { dashboard } from './controllers/dashboardController.js';
import jobRoutes from './routes/jobRoutes.js';
import applicationRoutes from './routes/applicationRoutes.js';

const app = express();
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '100kb' }));
app.get('/api/health', (req, res) => res.json({ message: 'CareerBridge API is running', database: 'connected' }));
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/applications', applicationRoutes);
for (const role of ['applicant', 'provider']) {
  app.get(`/api/${role}/dashboard`, authenticate, authorize(role), dashboard);
}
app.use((req, res) => res.status(404).json({ message: 'API route not found' }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = [400, 403, 404, 409, 413].includes(error.status) ? error.status : 500;
  const message = error.type === 'entity.parse.failed' ? 'Invalid JSON request body' : status === 413 ? 'Request body too large' : status === 500 ? 'Internal server error' : error.message;
  res.status(status).json({ message });
});
export default app;
