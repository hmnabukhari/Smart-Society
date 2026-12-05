import { Router } from 'express';
import { body, param } from 'express-validator';
import {
  createResident,
  deleteResident,
  getAllResidents,
  updateResident,
} from '../controllers/residentController';
import {
  createUnit,
  deleteUnit,
  getPublicUnits,
  updateUnit,
} from '../controllers/unitController';
import { authorize, protect } from '../middleware/authMiddleware';
import { validateRequest } from '../middleware/validateMiddleware';

export const residentRouter = Router();
residentRouter.use(protect, authorize('admin'));

residentRouter.get('/', getAllResidents);
residentRouter.post(
  '/',
  [
    body('fullName').isString().trim().isLength({ min: 2 }),
    body('email').isEmail().normalizeEmail(),
    body('phone').isString().trim().isLength({ min: 7 }),
    body('unitId').isMongoId(),
  ],
  validateRequest,
  createResident
);
residentRouter.put(
  '/:id',
  [param('id').isMongoId()],
  validateRequest,
  updateResident
);
residentRouter.delete('/:id', [param('id').isMongoId()], validateRequest, deleteResident);

export const unitRouter = Router();
unitRouter.get('/', getPublicUnits);
unitRouter.post(
  '/',
  protect,
  authorize('admin'),
  [
    body('block').isString().trim().notEmpty(),
    body('unitNumber').isString().trim().notEmpty(),
    body('floor').isInt({ min: 0 }),
  ],
  validateRequest,
  createUnit
);
unitRouter.put('/:id', protect, authorize('admin'), [param('id').isMongoId()], validateRequest, updateUnit);
unitRouter.delete('/:id', protect, authorize('admin'), [param('id').isMongoId()], validateRequest, deleteUnit);
