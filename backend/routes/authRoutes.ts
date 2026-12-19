import { Router } from 'express';
import { body } from 'express-validator';
import {
  changeMyPassword,
  getMe,
  getNotificationSettings,
  getSessionStatus,
  login,
  logout,
  registerResident,
  requestPasswordReset,
  resetPassword,
  updateMyNotificationPreference,
  updateMyProfile,
  updateSocietyNotificationPreference,
  verifyPasswordResetToken,
} from '../controllers/authController';
import { authorize, protect } from '../middleware/authMiddleware';
import { validateRequest } from '../middleware/validateMiddleware';
import { authLimiter, passwordResetLimiter } from '../middleware/rateLimitMiddleware';

const router = Router();

router.get('/session', getSessionStatus);

router.post(
  '/register',
  authLimiter,
  [
    body('fullName').isString().trim().isLength({ min: 2, max: 100 }).withMessage('Full name must be 2–100 characters.'),
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required.'),
    body('password').isString().isLength({ min: 6 }).withMessage('Password must be at least 6 characters.'),
    body('phone').isString().trim().isLength({ min: 7, max: 25 }).withMessage('Valid phone number is required.'),
    body('unitId').isMongoId().withMessage('Please select a residential unit.'),
  ],
  validateRequest,
  registerResident
);

router.post(
  '/login',
  authLimiter,
  [
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required.'),
    body('password').isString().notEmpty().withMessage('Password is required.'),
  ],
  validateRequest,
  login
);

router.post('/logout', logout);

router.post(
  '/forgot-password',
  passwordResetLimiter,
  [body('email').isEmail().normalizeEmail().withMessage('Please enter a valid email address.')],
  validateRequest,
  requestPasswordReset
);

router.get('/reset-password/verify', passwordResetLimiter, verifyPasswordResetToken);

router.post(
  '/reset-password',
  passwordResetLimiter,
  [
    body('token').isString().trim().isLength({ min: 64, max: 64 }).withMessage('Invalid password reset link.'),
    body('newPassword')
      .isString()
      .isLength({ min: 8, max: 128 })
      .withMessage('Password must be 8–128 characters.'),
    body('confirmPassword').isString().notEmpty().withMessage('Please confirm your new password.'),
  ],
  validateRequest,
  resetPassword
);

router.get('/me', protect, getMe);
router.put(
  '/profile',
  protect,
  [
    body('fullName').optional().isString().trim().isLength({ min: 2, max: 100 }),
    body('phone').optional().isString().trim().isLength({ min: 7, max: 25 }),
  ],
  validateRequest,
  updateMyProfile
);

router.put(
  '/password',
  protect,
  authLimiter,
  [
    body('currentPassword').isString().notEmpty().withMessage('Current password is required.'),
    body('newPassword')
      .isString()
      .isLength({ min: 6, max: 128 })
      .withMessage('New password must be at least 6 characters.'),
    body('confirmPassword').optional().isString(),
  ],
  validateRequest,
  changeMyPassword
);

router.get('/notifications', protect, getNotificationSettings);

router.patch(
  '/notifications',
  protect,
  [body('emailNotificationsEnabled').isBoolean().withMessage('Boolean preference is required.')],
  validateRequest,
  updateMyNotificationPreference
);

router.patch(
  '/society-notifications',
  protect,
  authorize('admin'),
  [body('emailNotificationsEnabled').isBoolean().withMessage('Boolean preference is required.')],
  validateRequest,
  updateSocietyNotificationPreference
);

export default router;
