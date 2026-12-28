import { Router } from 'express';
import {
  getWhatsAppStatus,
  handleWhatsAppIncoming,
} from '../controllers/whatsappController';
import { whatsappLimiter } from '../middleware/rateLimitMiddleware';

const router = Router();

// Public non-secret integration status check
router.get('/status', getWhatsAppStatus);

// Protected WAHA / n8n incoming WhatsApp webhook endpoint (constant-time secret check in controller)
router.post('/incoming', whatsappLimiter, handleWhatsAppIncoming);

export default router;
