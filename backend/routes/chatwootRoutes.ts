import { Router } from 'express';
import { body } from 'express-validator';
import {
  clearWebsiteAssistantHistory,
  getWebsiteAssistantHistory,
  getWidgetConfig,
  handleChatwootWebhook,
  handleWebsiteAssistantMessage,
} from '../controllers/chatwootController';
import { aiLimiter } from '../middleware/rateLimitMiddleware';
import { validateRequest } from '../middleware/validateMiddleware';

const router = Router();

// Public non-secret website widget config (optional authenticated HMAC identity hash)
router.get('/widget-config', getWidgetConfig);

// Hybrid Gemini AI website assistant history (strictly scoped to verified signed-in user)
router.get('/assistant/history', getWebsiteAssistantHistory);
router.delete('/assistant/history', clearWebsiteAssistantHistory);

// Hybrid website Gemini AI support endpoint (no dependency on Chatwoot paid API)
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

// Dedicated Chatwoot webhook endpoint (preserved for future self-hosted Chatwoot or WhatsApp integration)
router.post('/webhook', handleChatwootWebhook);

export default router;

