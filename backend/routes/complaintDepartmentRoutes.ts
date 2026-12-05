import { Router } from 'express';
import { body, param } from 'express-validator';
import {
  createComplaint,
  getComplaints,
  updateComplaintAdmin,
} from '../controllers/complaintController';
import {
  createDepartment,
  deleteDepartment,
  getDepartments,
  updateDepartment,
} from '../controllers/departmentController';
import { authorize, protect } from '../middleware/authMiddleware';
import { validateRequest } from '../middleware/validateMiddleware';

export const complaintRouter = Router();
complaintRouter.use(protect);

complaintRouter.get('/', getComplaints);
complaintRouter.post(
  '/',
  authorize('resident'),
  [
    body('title').isString().trim().isLength({ min: 4, max: 160 }).withMessage('Title must be at least 4 characters.'),
    body('description').isString().trim().isLength({ min: 10, max: 2000 }).withMessage('Description must be at least 10 characters.'),
  ],
  validateRequest,
  createComplaint
);
complaintRouter.patch(
  '/:id',
  authorize('admin'),
  [param('id').isMongoId()],
  validateRequest,
  updateComplaintAdmin
);

export const departmentRouter = Router();
departmentRouter.use(protect);

departmentRouter.get('/', getDepartments);
departmentRouter.post(
  '/',
  authorize('admin'),
  [
    body('name').isString().trim().isLength({ min: 2 }),
    body('headName').isString().trim().isLength({ min: 2 }),
    body('contactEmail').isEmail().normalizeEmail(),
  ],
  validateRequest,
  createDepartment
);
departmentRouter.put('/:id', authorize('admin'), [param('id').isMongoId()], validateRequest, updateDepartment);
departmentRouter.delete('/:id', authorize('admin'), [param('id').isMongoId()], validateRequest, deleteDepartment);
