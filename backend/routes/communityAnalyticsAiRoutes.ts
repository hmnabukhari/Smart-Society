import { Router } from 'express';
import { body, param } from 'express-validator';
import {
  createReview,
  getAllReviews,
  getVendorReviews,
} from '../controllers/reviewController';
import {
  createDoctor,
  createGym,
  createTutor,
  deleteDoctor,
  deleteGym,
  deleteTutor,
  getDoctors,
  getGyms,
  getTutors,
  updateDoctor,
  updateGym,
  updateTutor,
} from '../controllers/communityController';
import {
  getAdminAnalytics,
  getResidentAnalytics,
  getVendorAnalytics,
} from '../controllers/analyticsController';
import {
  aiClassifyService,
  aiComplaintSummary,
  aiManagementQuery,
  aiRecommendVendors,
  aiTriageComplaint,
} from '../controllers/aiController';
import { authorize, protect } from '../middleware/authMiddleware';
import { validateRequest } from '../middleware/validateMiddleware';
import { aiLimiter } from '../middleware/rateLimitMiddleware';

export const reviewRouter = Router();
reviewRouter.use(protect);
reviewRouter.get('/', authorize('admin'), getAllReviews);
reviewRouter.get('/vendor/:vendorId', [param('vendorId').isMongoId()], validateRequest, getVendorReviews);
reviewRouter.get('/me', authorize('vendor'), getVendorReviews);
reviewRouter.post(
  '/',
  authorize('resident'),
  [
    body('bookingId').isMongoId(),
    body('rating').isFloat({ min: 1, max: 5 }),
    body('comment').isString().trim().isLength({ min: 4, max: 1000 }),
  ],
  validateRequest,
  createReview
);

export const doctorRouter = Router();
doctorRouter.use(protect);
doctorRouter.get('/', getDoctors);
doctorRouter.post('/', authorize('admin'), [body('name').notEmpty(), body('specialization').notEmpty()], validateRequest, createDoctor);
doctorRouter.put('/:id', authorize('admin'), [param('id').isMongoId()], validateRequest, updateDoctor);
doctorRouter.delete('/:id', authorize('admin'), [param('id').isMongoId()], validateRequest, deleteDoctor);

export const tutorRouter = Router();
tutorRouter.use(protect);
tutorRouter.get('/', getTutors);
tutorRouter.post('/', authorize('admin'), [body('name').notEmpty(), body('qualification').notEmpty()], validateRequest, createTutor);
tutorRouter.put('/:id', authorize('admin'), [param('id').isMongoId()], validateRequest, updateTutor);
tutorRouter.delete('/:id', authorize('admin'), [param('id').isMongoId()], validateRequest, deleteTutor);

export const gymRouter = Router();
gymRouter.use(protect);
gymRouter.get('/', getGyms);
gymRouter.post('/', authorize('admin'), [body('gymName').notEmpty(), body('className').notEmpty()], validateRequest, createGym);
gymRouter.put('/:id', authorize('admin'), [param('id').isMongoId()], validateRequest, updateGym);
gymRouter.delete('/:id', authorize('admin'), [param('id').isMongoId()], validateRequest, deleteGym);

export const analyticsRouter = Router();
analyticsRouter.use(protect);
analyticsRouter.get('/resident', authorize('resident'), getResidentAnalytics);
analyticsRouter.get('/vendor', authorize('vendor'), getVendorAnalytics);
analyticsRouter.get('/admin', authorize('admin'), getAdminAnalytics);

export const aiRouter = Router();
aiRouter.use(protect, aiLimiter);
aiRouter.post(
  '/classify-service',
  authorize('resident'),
  [body('description').isString().trim().isLength({ min: 4, max: 1000 })],
  validateRequest,
  aiClassifyService
);
aiRouter.post(
  '/triage-complaint',
  authorize('resident'),
  [
    body('title').isString().trim().isLength({ min: 3, max: 160 }),
    body('description').isString().trim().isLength({ min: 5, max: 2000 }),
  ],
  validateRequest,
  aiTriageComplaint
);
aiRouter.post('/recommend-vendors', authorize('resident'), aiRecommendVendors);
aiRouter.post('/complaint-summary', authorize('admin'), aiComplaintSummary);
aiRouter.post(
  '/management-query',
  authorize('admin'),
  [body('question').isString().trim().isLength({ min: 3, max: 400 })],
  validateRequest,
  aiManagementQuery
);
