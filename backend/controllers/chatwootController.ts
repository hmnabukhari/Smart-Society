import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import type { Request, Response } from 'express';
import { getJwtSecret, type JwtPayload } from '../middleware/authMiddleware';
import { ChatwootWebhookEvent } from '../models/ChatwootWebhookEvent';
import { ChatwootConversationState } from '../models/ChatwootConversationState';
import { SupportChatSession } from '../models/SupportChatSession';
import { User, type UserRole } from '../models/User';
import {
  generateCustomerSupportReply,
  type CustomerSupportTurn,
  type CustomerSupportUserContext,
} from '../services/aiService';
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

function sanitizeClientHistory(rawHistory: unknown): CustomerSupportTurn[] {
  if (!Array.isArray(rawHistory)) return [];
  return rawHistory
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
}

function getFirstName(fullName?: string): string | undefined {
  const first = String(fullName || '').trim().split(/\s+/)[0];
  return first ? first.slice(0, 40) : undefined;
}

interface StoredSessionSnapshot {
  recentHistory?: Array<{ role: 'user' | 'assistant'; text: string; timestamp?: Date }>;
  handoffActive?: boolean;
  handoffReason?: string;
}

export interface WebsiteAssistantDependencies {
  isDbConnected: () => boolean;
  extractUserId: (req: Request) => string | undefined;
  findUserSummary: (userId: string) => Promise<{ fullName?: string; role?: UserRole } | null>;
  findSession: (userId: string) => Promise<StoredSessionSnapshot | null>;
  saveSession: (params: {
    userId: string;
    userRole: UserRole;
    recentHistory: Array<{ role: 'user' | 'assistant'; text: string; timestamp: Date }>;
    handoffActive: boolean;
    handoffReason: string;
  }) => Promise<unknown>;
  generateReply: typeof generateCustomerSupportReply;
}

const defaultAssistantDeps: WebsiteAssistantDependencies = {
  isDbConnected: () => mongoose.connection.readyState === 1,
  extractUserId: extractOptionalUserId,
  findUserSummary: async (userId) => {
    if (!mongoose.isValidObjectId(userId)) return null;
    return User.findById(userId).select('fullName role').lean<{ fullName?: string; role?: UserRole }>();
  },
  findSession: async (userId) => {
    if (!mongoose.isValidObjectId(userId)) return null;
    return SupportChatSession.findOne({ userId, channel: 'website' })
      .select('recentHistory handoffActive handoffReason')
      .lean<StoredSessionSnapshot>();
  },
  saveSession: async ({ userId, userRole, recentHistory, handoffActive, handoffReason }) => {
    if (!mongoose.isValidObjectId(userId)) return null;
    return SupportChatSession.findOneAndUpdate(
      { userId, channel: 'website' },
      {
        $set: {
          userRole,
          recentHistory,
          handoffActive,
          handoffReason,
          lastMessageAt: new Date(),
        },
      },
      { upsert: true, returnDocument: 'after' }
    );
  },
  generateReply: generateCustomerSupportReply,
};

export async function getWebsiteAssistantHistory(req: Request, res: Response): Promise<void> {
  const userId = extractOptionalUserId(req);
  if (!userId || mongoose.connection.readyState !== 1 || !mongoose.isValidObjectId(userId)) {
    res.json({
      success: true,
      data: { messages: [], handoffActive: false, handoffReason: '' },
    });
    return;
  }

  try {
    const session = await SupportChatSession.findOne({ userId, channel: 'website' })
      .select('recentHistory handoffActive handoffReason')
      .lean<StoredSessionSnapshot>();

    res.json({
      success: true,
      data: {
        messages: (session?.recentHistory || []).slice(-12).map((turn, idx) => ({
          id: `saved-${idx}-${turn.timestamp ? new Date(turn.timestamp).getTime() : idx}`,
          role: turn.role,
          text: turn.text,
        })),
        handoffActive: Boolean(session?.handoffActive),
        handoffReason: session?.handoffReason || '',
      },
    });
  } catch (err) {
    console.warn('Could not load support chat history:', err instanceof Error ? err.message : err);
    res.json({
      success: true,
      data: { messages: [], handoffActive: false, handoffReason: '' },
    });
  }
}

export async function clearWebsiteAssistantHistory(req: Request, res: Response): Promise<void> {
  const userId = extractOptionalUserId(req);
  if (userId && mongoose.connection.readyState === 1 && mongoose.isValidObjectId(userId)) {
    try {
      await SupportChatSession.deleteOne({ userId, channel: 'website' });
    } catch (err) {
      console.warn('Could not clear support chat history:', err instanceof Error ? err.message : err);
    }
  }

  res.json({ success: true });
}

export function createWebsiteAssistantHandler(
  overrides?: Partial<WebsiteAssistantDependencies>
): (req: Request, res: Response) => Promise<void> {
  const deps: WebsiteAssistantDependencies = {
    ...defaultAssistantDeps,
    ...overrides,
  };

  return async function handleWebsiteAssistantRequest(req: Request, res: Response): Promise<void> {
    if (!deps.isDbConnected()) {
      res.status(503).json({
        success: false,
        message: 'Database is initializing. Please try again in a moment or talk to human support.',
        offerHumanSupport: true,
        retryable: true,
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

    const clientHistory = sanitizeClientHistory(req.body?.history);
    const userId = deps.extractUserId(req);
    let userContext: CustomerSupportUserContext | undefined;
    let storedHistory: CustomerSupportTurn[] = [];

    if (userId) {
      try {
        const [userSummary, session] = await Promise.all([
          deps.findUserSummary(userId),
          deps.findSession(userId),
        ]);
        if (userSummary?.role) {
          userContext = {
            role: userSummary.role,
            firstName: getFirstName(userSummary.fullName),
          };
        }
        if (Array.isArray(session?.recentHistory) && session.recentHistory.length > 0) {
          storedHistory = session.recentHistory
            .slice(-8)
            .map((turn) => ({ role: turn.role, text: turn.text }));
        }
      } catch (err) {
        console.warn('Support assistant user context lookup failed:', err instanceof Error ? err.message : err);
      }
    }

    const recentHistory = storedHistory.length > 0 ? storedHistory : clientHistory;

    const aiResult = await deps.generateReply({
      message,
      channel: 'website',
      recentHistory,
      ...(userContext ? { userContext } : {}),
    });

    if (aiResult.aiError) {
      res.status(aiResult.aiErrorStatus || 502).json({
        success: false,
        message: aiResult.aiError,
        offerHumanSupport: true,
        retryable: aiResult.retryable !== false,
      });
      return;
    }

    if (userId && userContext?.role) {
      const now = new Date();
      const updatedTurns = [
        ...recentHistory.map((turn) => ({
          role: turn.role,
          text: turn.text.slice(0, 2000),
          timestamp: now,
        })),
        { role: 'user' as const, text: message.slice(0, 2000), timestamp: now },
        { role: 'assistant' as const, text: aiResult.reply.slice(0, 2000), timestamp: new Date() },
      ].slice(-12);

      try {
        await deps.saveSession({
          userId,
          userRole: userContext.role,
          recentHistory: updatedTurns,
          handoffActive: Boolean(aiResult.needsHumanHandoff),
          handoffReason: aiResult.handoffReason || '',
        });
      } catch (err) {
        console.warn('Could not persist support chat history:', err instanceof Error ? err.message : err);
      }
    }

    res.json({
      success: true,
      data: {
        reply: aiResult.reply,
        intent: aiResult.intent,
        needsHumanHandoff: aiResult.needsHumanHandoff,
        handoffReason: aiResult.handoffReason,
        offerHumanSupport: Boolean(aiResult.needsHumanHandoff),
        aiSource: aiResult.aiSource,
        roleContext: userContext?.role || 'guest',
      },
    });
  };
}

export const handleWebsiteAssistantMessage = createWebsiteAssistantHandler();

function isDuplicateKeyError(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === 'object' &&
      'code' in err &&
      (err as { code?: number }).code === 11000
  );
}

function extractQueryParamString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

export interface WebhookLogRecord {
  status: 'processing' | 'processed' | 'ignored' | 'handoff' | 'failed';
  reason?: string;
  save: () => Promise<unknown>;
}

interface ConversationStateSnapshot {
  handoffActive?: boolean;
  lastInboundMessageId?: number;
  recentHistory?: Array<{ role: 'user' | 'assistant'; text: string }>;
}

export interface ChatwootWebhookDependencies {
  isDbConnected: () => boolean;
  getConfig: typeof getChatwootConfig;
  createWebhookEvent: (doc: {
    eventKey: string;
    eventType: string;
    accountId: number;
    conversationId: number;
    messageId?: number;
    channel: string;
    status: 'processing' | 'processed' | 'ignored' | 'handoff' | 'failed';
  }) => Promise<WebhookLogRecord>;
  findConversationState: (conversationId: number) => Promise<ConversationStateSnapshot | null>;
  updateConversationState: (
    conversationId: number,
    setFields: Record<string, unknown>
  ) => Promise<unknown>;
  upsertConversationState: (
    conversationId: number,
    setFields: Record<string, unknown>
  ) => Promise<unknown>;
  generateReply: typeof generateCustomerSupportReply;
  sendPublicMessage: typeof sendChatwootPublicMessage;
  triggerHandoff: typeof triggerChatwootHumanHandoff;
  onBackgroundTask?: (promise: Promise<void>) => void;
}

const defaultWebhookDeps: ChatwootWebhookDependencies = {
  isDbConnected: () => mongoose.connection.readyState === 1,
  getConfig: getChatwootConfig,
  createWebhookEvent: (doc) => ChatwootWebhookEvent.create(doc),
  findConversationState: (conversationId) =>
    ChatwootConversationState.findOne({ conversationId }).lean<ConversationStateSnapshot>(),
  updateConversationState: (conversationId, setFields) =>
    ChatwootConversationState.updateOne({ conversationId }, { $set: setFields }),
  upsertConversationState: (conversationId, setFields) =>
    ChatwootConversationState.findOneAndUpdate(
      { conversationId },
      { $set: setFields },
      { upsert: true, returnDocument: 'after' }
    ),
  generateReply: generateCustomerSupportReply,
  sendPublicMessage: sendChatwootPublicMessage,
  triggerHandoff: triggerChatwootHumanHandoff,
};

async function processWebhookActionAsync(params: {
  action: Exclude<ReturnType<typeof classifyChatwootWebhookEvent>, { action: 'ignore' }>;
  payload: ChatwootWebhookPayload;
  webhookLog: WebhookLogRecord;
  supportTeamId: number | null;
  deps: ChatwootWebhookDependencies;
}): Promise<void> {
  const { action, payload, webhookLog, supportTeamId, deps } = params;

  try {
    // WhatsApp / channel delivery status updates (never reply to these)
    if (action.action === 'delivery_event') {
      if (action.deliveryStatus === 'failed') {
        console.warn(
          `Chatwoot outbound delivery failed (channel=${action.channel}, conversation=${action.conversationId}, message=${action.messageId ?? 'unknown'})`
        );
      }
      webhookLog.status = 'processed';
      webhookLog.reason = `Delivery status "${action.deliveryStatus}" recorded.`;
      await webhookLog.save();
      return;
    }

    // Human agent takeover or assignment -> pause AI immediately
    if (action.action === 'pause_for_human_agent') {
      await deps.upsertConversationState(action.conversationId, {
        accountId: action.accountId,
        ...(action.inboxId ? { inboxId: action.inboxId } : {}),
        channel: action.channel,
        handoffActive: true,
        handoffReason: action.reason,
        assignedAgentId: action.assignedAgentId ?? null,
        conversationStatus: 'open',
        handoffTriggeredAt: new Date(),
      });

      webhookLog.status = 'handoff';
      webhookLog.reason = action.reason;
      await webhookLog.save();
      return;
    }

    // Conversation resolved or returned to pending -> resume AI for future inquiries
    if (action.action === 'resume_ai') {
      await deps.upsertConversationState(action.conversationId, {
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
      });

      webhookLog.status = 'processed';
      webhookLog.reason = action.reason;
      await webhookLog.save();
      return;
    }

    // Incoming customer message -> check conversation handoff state
    const existingState = await deps.findConversationState(action.conversationId);

    if (existingState?.handoffActive) {
      await deps.updateConversationState(action.conversationId, {
        lastInboundAt: new Date(),
        ...(action.messageId ? { lastInboundMessageId: action.messageId } : {}),
      });

      webhookLog.status = 'ignored';
      webhookLog.reason = 'Conversation is currently handled by a human agent; AI paused.';
      await webhookLog.save();
      return;
    }

    if (action.messageId && existingState?.lastInboundMessageId === action.messageId) {
      webhookLog.status = 'ignored';
      webhookLog.reason = 'Message already processed for this conversation.';
      await webhookLog.save();
      return;
    }

    const inboundAt = new Date();
    const recentHistory = (existingState?.recentHistory || []).map((t) => ({
      role: t.role,
      text: t.text,
    }));

    // Generate Gemini AI customer-support reply (strictly non-confidential context)
    const aiResult = await deps.generateReply({
      message: action.content,
      channel: action.channel,
      hasAttachmentsOnly: action.hasAttachmentsOnly,
      recentHistory,
    });

    // Deliver public reply back to Chatwoot (never private note)
    const delivery = await deps.sendPublicMessage({
      accountId: action.accountId,
      conversationId: action.conversationId,
      content: aiResult.reply,
      channel: action.channel,
      lastInboundAt: inboundAt,
    });

    if (!delivery.ok) {
      console.error(
        `Chatwoot async delivery failed (conversation=${action.conversationId}): ${delivery.error || 'Unknown error'}`
      );
      webhookLog.status = 'failed';
      webhookLog.reason = delivery.error || 'Failed to deliver Chatwoot reply.';
      await webhookLog.save();
      return;
    }

    // Trigger Chatwoot handoff if requested or low confidence / emergency
    if (aiResult.needsHumanHandoff) {
      const handoffRes = await deps.triggerHandoff({
        accountId: action.accountId,
        conversationId: action.conversationId,
        teamId: supportTeamId,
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

    await deps.upsertConversationState(action.conversationId, {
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
    });

    webhookLog.status = aiResult.needsHumanHandoff ? 'handoff' : 'processed';
    webhookLog.reason = aiResult.needsHumanHandoff
      ? aiResult.handoffReason
      : `AI replied (${aiResult.intent})`;
    await webhookLog.save();
  } catch (err) {
    console.error('Chatwoot async webhook processing error:', err);
    try {
      webhookLog.status = 'failed';
      webhookLog.reason = err instanceof Error ? err.message : 'Unexpected processing error';
      await webhookLog.save();
    } catch (saveErr) {
      console.error('Chatwoot webhook failure-state persistence error:', saveErr);
    }
  }
}

export function createChatwootWebhookHandler(
  overrides?: Partial<ChatwootWebhookDependencies>
): (req: RawBodyRequest, res: Response) => Promise<void> {
  const deps: ChatwootWebhookDependencies = {
    ...defaultWebhookDeps,
    ...overrides,
  };

  return async function handleChatwootWebhookRequest(
    req: RawBodyRequest,
    res: Response
  ): Promise<void> {
    const cfg = deps.getConfig();
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body || {}), 'utf8');
    const signatureHeader = req.get('x-chatwoot-signature') || req.get('x-hub-signature-256');
    const timestampHeader = req.get('x-chatwoot-timestamp');
    const directSecretHeader = req.get('x-webhook-secret') || req.get('x-chatwoot-webhook-secret');
    const querySecret = extractQueryParamString(req.query?.secret);
    const queryToken = extractQueryParamString(req.query?.token);

    // 1. Strictly validate webhook signature or shared secret before touching state or calling AI
    const sigCheck = verifyChatwootWebhookSignature({
      secret: cfg.webhookSecret,
      rawBody,
      signatureHeader,
      timestampHeader,
      directSecretHeader,
      querySecret,
      queryToken,
    });

    if (!sigCheck.valid) {
      console.warn(`Chatwoot webhook signature check failed: ${sigCheck.reason}`);
      res.status(401).json({
        success: false,
        message: sigCheck.reason || 'Invalid webhook signature.',
      });
      return;
    }

    // 2. Refuse automated processing if MongoDB is disconnected
    if (!deps.isDbConnected()) {
      console.error('Chatwoot webhook rejected: MongoDB is not connected.');
      res.status(503).json({
        success: false,
        message: 'Persistence layer unavailable. Automated replies paused.',
      });
      return;
    }

    // 3. Validate Chatwoot account, inbox, and classify event
    const payload = (req.body || {}) as ChatwootWebhookPayload;
    const action = classifyChatwootWebhookEvent(
      payload,
      cfg.allowedInboxIds,
      cfg.accountId > 0 ? cfg.accountId : undefined
    );

    if (action.action === 'ignore') {
      res.status(200).json({
        success: true,
        ignored: true,
        reason: action.reason,
      });
      return;
    }

    // 4. Atomic deduplication in MongoDB via unique eventKey index
    const eventKey = buildChatwootEventKey(payload);
    let webhookLog: WebhookLogRecord;
    try {
      webhookLog = await deps.createWebhookEvent({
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

    // 5. Acknowledge immediately (<5s Chatwoot Agent Bot SLA), then process AI + Chatwoot API asynchronously
    res.status(200).json({
      success: true,
      accepted: true,
      eventKey,
      action: action.action,
    });

    const backgroundPromise = new Promise<void>((resolve) => {
      setImmediate(() => {
        void processWebhookActionAsync({
          action,
          payload,
          webhookLog,
          supportTeamId: cfg.supportTeamId,
          deps,
        }).finally(resolve);
      });
    });

    deps.onBackgroundTask?.(backgroundPromise);
  };
}

export const handleChatwootWebhook = createChatwootWebhookHandler();
