import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import type { Request, Response } from 'express';
import { getJwtSecret, type JwtPayload } from '../middleware/authMiddleware';
import { ChatwootWebhookEvent } from '../models/ChatwootWebhookEvent';
import { ChatwootConversationState } from '../models/ChatwootConversationState';
import { generateCustomerSupportReply } from '../services/aiService';
import {
  buildChatwootEventKey,
  classifyChatwootWebhookEvent,
  verifyChatwootWebhookSignature,
  type ChatwootWebhookPayload,
} from '../services/chatwootHelpers';
import {
  getChatwootConfig,
  getChatwootPublicWidgetConfig,
  sendChatwootPublicMessage,
  triggerChatwootHumanHandoff,
} from '../services/chatwootService';

export interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

function extractOptionalUserId(req: Request): string | undefined {
  try {
    const authHeader = req.headers.authorization;
    const token =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : req.cookies?.smartsociety_token
        ? String(req.cookies.smartsociety_token)
        : '';
    if (!token) return undefined;
    const decoded = jwt.verify(token, getJwtSecret()) as JwtPayload;
    return decoded?.userId;
  } catch {
    return undefined;
  }
}

export async function getWidgetConfig(req: Request, res: Response): Promise<void> {
  const userId = extractOptionalUserId(req);
  const widgetConfig = getChatwootPublicWidgetConfig(userId);
  res.json({
    success: true,
    data: widgetConfig,
  });
}

export async function handleWebsiteAssistantMessage(req: Request, res: Response): Promise<void> {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({
      success: false,
      message: 'Database is initializing. Please try again in a moment.',
    });
    return;
  }

  const message = String(req.body?.message || '').trim();
  if (!message) {
    res.status(400).json({
      success: false,
      message: 'Please enter a message.',
    });
    return;
  }

  const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
  const recentHistory = rawHistory
    .slice(-8)
    .filter(
      (item: unknown): item is { role: 'user' | 'assistant'; text: string } =>
        Boolean(
          item &&
            typeof item === 'object' &&
            ((item as { role?: string }).role === 'user' ||
              (item as { role?: string }).role === 'assistant') &&
            typeof (item as { text?: unknown }).text === 'string'
        )
    )
    .map((item: { role: 'user' | 'assistant'; text: string }) => ({
      role: item.role,
      text: item.text.trim().slice(0, 1000),
    }))
    .filter((item: { role: 'user' | 'assistant'; text: string }) => Boolean(item.text));

  const aiResult = await generateCustomerSupportReply({
    message,
    channel: 'website',
    recentHistory,
  });

  if (aiResult.aiError) {
    res.status(502).json({
      success: false,
      message: aiResult.aiError,
    });
    return;
  }

  res.json({
    success: true,
    data: {
      reply: aiResult.reply,
      intent: aiResult.intent,
      needsHumanHandoff: aiResult.needsHumanHandoff,
      handoffReason: aiResult.handoffReason,
    },
  });
}

function isDuplicateKeyError(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === 'object' &&
      'code' in err &&
      (err as { code?: number }).code === 11000
  );
}

export async function handleChatwootWebhook(req: RawBodyRequest, res: Response): Promise<void> {
  // 1. Refuse automated processing if MongoDB is disconnected
  if (mongoose.connection.readyState !== 1) {
    console.error('Chatwoot webhook rejected: MongoDB is not connected.');
    res.status(503).json({
      success: false,
      message: 'Persistence layer unavailable. Automated replies paused.',
    });
    return;
  }

  const cfg = getChatwootConfig();
  const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body || {}), 'utf8');
  const signatureHeader = req.get('x-chatwoot-signature') || req.get('x-hub-signature-256');
  const timestampHeader = req.get('x-chatwoot-timestamp');
  const directSecretHeader = req.get('x-webhook-secret') || req.get('x-chatwoot-webhook-secret');

  // 2. Strictly validate webhook signature before touching state or calling AI
  const sigCheck = verifyChatwootWebhookSignature({
    secret: cfg.webhookSecret,
    rawBody,
    signatureHeader,
    timestampHeader,
    directSecretHeader,
  });

  if (!sigCheck.valid) {
    console.warn(`Chatwoot webhook signature check failed: ${sigCheck.reason}`);
    res.status(401).json({
      success: false,
      message: sigCheck.reason || 'Invalid webhook signature.',
    });
    return;
  }

  const payload = (req.body || {}) as ChatwootWebhookPayload;
  const action = classifyChatwootWebhookEvent(payload, cfg.allowedInboxIds);

  if (action.action === 'ignore') {
    res.status(200).json({
      success: true,
      ignored: true,
      reason: action.reason,
    });
    return;
  }

  // 3. Atomic deduplication in MongoDB via unique eventKey index
  const eventKey = buildChatwootEventKey(payload);
  let webhookLog;
  try {
    webhookLog = await ChatwootWebhookEvent.create({
      eventKey,
      eventType: String(payload.event || 'unknown'),
      accountId: action.accountId,
      conversationId: action.conversationId,
      messageId: 'messageId' in action ? action.messageId : payload.id,
      channel: action.channel,
      status: 'processing',
    });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      res.status(200).json({
        success: true,
        duplicate: true,
        eventKey,
      });
      return;
    }
    console.error('Chatwoot webhook deduplication insert failed:', err);
    res.status(503).json({
      success: false,
      message: 'Could not persist webhook event safely.',
    });
    return;
  }

  try {
    // 4. WhatsApp / channel delivery status updates (never reply to these)
    if (action.action === 'delivery_event') {
      if (action.deliveryStatus === 'failed') {
        console.warn(
          `Chatwoot outbound delivery failed (channel=${action.channel}, conversation=${action.conversationId}, message=${action.messageId ?? 'unknown'})`
        );
      }
      webhookLog.status = 'processed';
      webhookLog.reason = `Delivery status "${action.deliveryStatus}" recorded.`;
      await webhookLog.save();
      res.status(200).json({ success: true, deliveryStatus: action.deliveryStatus });
      return;
    }

    // 5. Human agent takeover or assignment -> pause AI immediately
    if (action.action === 'pause_for_human_agent') {
      await ChatwootConversationState.findOneAndUpdate(
        { conversationId: action.conversationId },
        {
          $set: {
            accountId: action.accountId,
            ...(action.inboxId ? { inboxId: action.inboxId } : {}),
            channel: action.channel,
            handoffActive: true,
            handoffReason: action.reason,
            assignedAgentId: action.assignedAgentId ?? null,
            conversationStatus: 'open',
            handoffTriggeredAt: new Date(),
          },
        },
        { upsert: true, returnDocument: 'after' }
      );

      webhookLog.status = 'handoff';
      webhookLog.reason = action.reason;
      await webhookLog.save();
      res.status(200).json({ success: true, handoffActive: true });
      return;
    }

    // 6. Conversation resolved or returned to pending -> resume AI for future inquiries
    if (action.action === 'resume_ai') {
      await ChatwootConversationState.findOneAndUpdate(
        { conversationId: action.conversationId },
        {
          $set: {
            accountId: action.accountId,
            ...(action.inboxId ? { inboxId: action.inboxId } : {}),
            channel: action.channel,
            handoffActive: false,
            handoffReason: '',
            assignedAgentId: null,
            conversationStatus:
              String(payload.conversation?.status || '').toLowerCase() === 'pending'
                ? 'pending'
                : 'resolved',
            resumedAt: new Date(),
          },
        },
        { upsert: true, returnDocument: 'after' }
      );

      webhookLog.status = 'processed';
      webhookLog.reason = action.reason;
      await webhookLog.save();
      res.status(200).json({ success: true, handoffActive: false, resumed: true });
      return;
    }

    // 7. Incoming customer message -> check conversation handoff state
    const existingState = await ChatwootConversationState.findOne({
      conversationId: action.conversationId,
    }).lean();

    if (existingState?.handoffActive) {
      await ChatwootConversationState.updateOne(
        { conversationId: action.conversationId },
        {
          $set: {
            lastInboundAt: new Date(),
            ...(action.messageId ? { lastInboundMessageId: action.messageId } : {}),
          },
        }
      );

      webhookLog.status = 'ignored';
      webhookLog.reason = 'Conversation is currently handled by a human agent; AI paused.';
      await webhookLog.save();
      res.status(200).json({
        success: true,
        ignored: true,
        handoffActive: true,
        reason: webhookLog.reason,
      });
      return;
    }

    if (action.messageId && existingState?.lastInboundMessageId === action.messageId) {
      webhookLog.status = 'ignored';
      webhookLog.reason = 'Message already processed for this conversation.';
      await webhookLog.save();
      res.status(200).json({ success: true, duplicate: true });
      return;
    }

    const inboundAt = new Date();
    const recentHistory = (
      (existingState?.recentHistory as Array<{ role: 'user' | 'assistant'; text: string }> | undefined) || []
    ).map((t) => ({
      role: t.role,
      text: t.text,
    }));

    // 8. Generate Gemini AI customer-support reply (strictly non-confidential context)
    const aiResult = await generateCustomerSupportReply({
      message: action.content,
      channel: action.channel,
      hasAttachmentsOnly: action.hasAttachmentsOnly,
      recentHistory,
    });

    // 9. Deliver public reply back to Chatwoot (never private note)
    const delivery = await sendChatwootPublicMessage({
      accountId: action.accountId,
      conversationId: action.conversationId,
      content: aiResult.reply,
      channel: action.channel,
      lastInboundAt: inboundAt,
    });

    if (!delivery.ok) {
      webhookLog.status = 'failed';
      webhookLog.reason = delivery.error || 'Failed to deliver Chatwoot reply.';
      await webhookLog.save();
      res.status(502).json({
        success: false,
        message: 'Failed to deliver automated response to Chatwoot.',
      });
      return;
    }

    // 10. Trigger Chatwoot handoff if requested or low confidence / emergency
    if (aiResult.needsHumanHandoff) {
      const handoffRes = await triggerChatwootHumanHandoff({
        accountId: action.accountId,
        conversationId: action.conversationId,
        teamId: cfg.supportTeamId,
      });
      if (!handoffRes.ok) {
        console.warn(
          `Chatwoot handoff status toggle failed for conversation ${action.conversationId}: ${handoffRes.error}`
        );
      }
    }

    const updatedTurns = [
      ...recentHistory,
      { role: 'user' as const, text: action.content || '[Attachment]', timestamp: inboundAt },
      { role: 'assistant' as const, text: aiResult.reply, timestamp: new Date() },
    ].slice(-10);

    await ChatwootConversationState.findOneAndUpdate(
      { conversationId: action.conversationId },
      {
        $set: {
          accountId: action.accountId,
          ...(action.inboxId ? { inboxId: action.inboxId } : {}),
          channel: action.channel,
          ...(action.contactId ? { contactId: action.contactId } : {}),
          contactName: action.contactName,
          contactPhone: action.contactPhone,
          handoffActive: aiResult.needsHumanHandoff,
          handoffReason: aiResult.handoffReason,
          conversationStatus: aiResult.needsHumanHandoff ? 'open' : 'pending',
          recentHistory: updatedTurns,
          lastInboundAt: inboundAt,
          ...(action.messageId ? { lastInboundMessageId: action.messageId } : {}),
          ...(delivery.messageId ? { lastOutboundMessageId: delivery.messageId } : {}),
          ...(aiResult.needsHumanHandoff ? { handoffTriggeredAt: new Date() } : {}),
        },
      },
      { upsert: true, new: true }
    );

    webhookLog.status = aiResult.needsHumanHandoff ? 'handoff' : 'processed';
    webhookLog.reason = aiResult.needsHumanHandoff
      ? aiResult.handoffReason
      : `AI replied (${aiResult.intent})`;
    await webhookLog.save();

    res.status(200).json({
      success: true,
      intent: aiResult.intent,
      handoffActive: aiResult.needsHumanHandoff,
      outboundMessageId: delivery.messageId,
    });
  } catch (err) {
    console.error('Chatwoot webhook processing error:', err);
    try {
      webhookLog.status = 'failed';
      webhookLog.reason = err instanceof Error ? err.message : 'Unexpected processing error';
      await webhookLog.save();
    } catch {
      // Ignore secondary logging error
    }
    res.status(500).json({
      success: false,
      message: 'Failed to process Chatwoot webhook event.',
    });
  }
}
