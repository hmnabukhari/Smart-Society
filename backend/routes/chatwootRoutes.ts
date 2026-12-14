import { Router } from 'express';
import { getWidgetConfig, handleChatwootWebhook } from '../controllers/chatwootController';

const router = Router();

// Public non-secret website widget config (optional authenticated HMAC identity hash)
router.get('/widget-config', getWidgetConfig);

// Dedicated Chatwoot webhook endpoint (signature-verified in controller)
router.post('/webhook', handleChatwootWebhook);

export default router;
