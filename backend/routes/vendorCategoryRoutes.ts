import { Router } from 'express';
import { body, param } from 'express-validator';
import {
  createCategory,
  deleteCategory,
  getCategories,
  updateCategory,
} from '../controllers/categoryController';
import {
  createVendor,
  getMyVendorProfile,
  getVendorById,
  getVendors,
  toggleVendorStatus,
  updateMyAvailability,
  updateMyVendorProfile,
  updateVendor,
} from '../controllers/vendorController';
import { authorize, protect } from '../middleware/authMiddleware';
import { validateRequest } from '../middleware/validateMiddleware';

export const categoryRouter = Router();
categoryRouter.use(protect);
categoryRouter.get('/', getCategories);
categoryRouter.post(
  '/',
  authorize('admin'),
  [body('name').isString().trim().isLength({ min: 2 }), body('description').isString().trim().notEmpty()],
  validateRequest,
  createCategory
);
categoryRouter.put('/:id', authorize('admin'), [param('id').isMongoId()], validateRequest, updateCategory);
categoryRouter.delete('/:id', authorize('admin'), [param('id').isMongoId()], validateRequest, deleteCategory);

export const vendorRouter = Router();
vendorRouter.use(protect);

// Vendor self-service endpoints must come before /:id
vendorRouter.get('/me/profile', authorize('vendor'), getMyVendorProfile);
vendorRouter.put('/me/profile', authorize('vendor'), updateMyVendorProfile);
vendorRouter.patch('/me/availability', authorize('vendor'), updateMyAvailability);

vendorRouter.get('/', getVendors);
vendorRouter.get('/:id', [param('id').isMongoId()], validateRequest, getVendorById);
vendorRouter.post(
  '/',
  authorize('admin'),
  [
    body('businessName').isString().trim().isLength({ min: 2 }),
    body('contactEmail').isEmail().normalizeEmail(),
    body('contactPhone').isString().trim().isLength({ min: 7 }),
    body('categoryId').isMongoId(),
    body('description').isString().trim().isLength({ min: 5 }),
    body('basePrice').isFloat({ min: 0 }),
  ],
  validateRequest,
  createVendor
);
vendorRouter.put('/:id', authorize('admin'), [param('id').isMongoId()], validateRequest, updateVendor);
vendorRouter.patch(
  '/:id/status',
  authorize('admin'),
  [param('id').isMongoId()],
  validateRequest,
  toggleVendorStatus
);
