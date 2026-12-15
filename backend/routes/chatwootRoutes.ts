import { Router } from 'express';
import { body } from 'express-validator';
import {
  getWidgetConfig,
  handleChatwootWebhook,
  handleWebsiteAssistantMessage,
} from '../controllers/chatwootController';
import { aiLimiter } from '../middleware/rateLimitMiddleware';
import { validateRequest } from '../middleware/validateMiddleware';

const router = Router();

// Public non-secret website widget config (optional authenticated HMAC identity hash)
router.get('/widget-config', getWidgetConfig);

// Fallback website Gemini AI support endpoint used when external Chatwoot tokens are not yet set
router.post(
  '/assistant',
  aiLimiter,
  [
    body('message')
      .isString()
      .trim()
      .isLength({ min: 1, max: 1000 })
      .withMessage('Message must be 1–1000 characters.'),
    body('history').optional().isArray({ max: 10 }),
  ],
  validateRequest,
  handleWebsiteAssistantMessage
);

// Dedicated Chatwoot webhook endpoint (signature-verified in controller)
router.post('/webhook', handleChatwootWebhook);

export default router;
