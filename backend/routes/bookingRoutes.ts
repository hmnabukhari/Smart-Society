import { Router } from 'express';
import { body, param } from 'express-validator';
import {
  createBooking,
  getBookings,
  updateBookingStatus,
} from '../controllers/bookingController';
import { authorize, protect } from '../middleware/authMiddleware';
import { validateRequest } from '../middleware/validateMiddleware';

const router = Router();
router.use(protect);

router.get('/', getBookings);

router.post(
  '/',
  authorize('resident'),
  [
    body('vendorId').isMongoId().withMessage('Valid vendor is required.'),
    body('problemDescription').isString().trim().isLength({ min: 5, max: 1000 }).withMessage('Please describe the service issue (at least 5 characters).'),
    body('scheduledDate').matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Valid date (YYYY-MM-DD) is required.'),
    body('timeSlot').isString().trim().notEmpty().withMessage('Please select a time slot.'),
  ],
  validateRequest,
  createBooking
);

router.patch(
  '/:id/status',
  [
    param('id').isMongoId(),
    body('status').isIn(['Pending', 'Accepted', 'Rejected', 'In Progress', 'Completed', 'Cancelled']),
  ],
  validateRequest,
  updateBookingStatus
);

export default router;
