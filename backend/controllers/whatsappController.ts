import mongoose from 'mongoose';
import type { Request, Response } from 'express';
import { User, type UserRole } from '../models/User';
import { WhatsAppConversation } from '../models/WhatsAppConversation';
import {
  generateCustomerSupportReply,
  type CustomerSupportTurn,
  type CustomerSupportUserContext,
} from '../services/aiService';
import { formatReplyForChannel } from '../services/chatwootHelpers';
import {
  buildPhoneLookupRegex,
  doPhonesMatch,
  getPhoneSuffixForLookup,
  isResumeAiCommand,
  parseIncomingWhatsAppPayload,
  verifyWhatsAppSecret,
} from '../services/whatsappHelpers';

interface MatchedUserSummary {
  _id: unknown;
  fullName?: string;
  role?: UserRole;
  phone?: string;
}

interface StoredWhatsAppSession {
  chatId: string;
  recentHistory?: Array<{ role: 'user' | 'assistant'; text: string; timestamp?: Date }>;
  processedMessageIds?: string[];
  handoffActive?: boolean;
  handoffReason?: string;
}

export interface WhatsAppControllerDependencies {
  isDbConnected: () => boolean;
  getWebhookSecret: () => string | undefined;
  getPortalUrl: () => string;
  findConversation: (chatId: string) => Promise<StoredWhatsAppSession | null>;
  saveConversation: (
    chatId: string,
    setFields: Record<string, unknown>
  ) => Promise<unknown>;
  findUserByPhone: (phoneDigits: string) => Promise<MatchedUserSummary | null>;
  generateReply: typeof generateCustomerSupportReply;
}

function resolvePublicPortalUrl(): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const azureHost = process.env.WEBSITE_HOSTNAME?.trim();
  if (azureHost && /^[a-z0-9.-]+$/i.test(azureHost)) {
    return `https://${azureHost}`;
  }
  return '';
}

function getFirstName(fullName?: string): string | undefined {
  const first = String(fullName || '').trim().split(/\s+/)[0];
  return first ? first.slice(0, 40) : undefined;
}

const defaultWhatsAppDeps: WhatsAppControllerDependencies = {
  isDbConnected: () => mongoose.connection.readyState === 1,
  getWebhookSecret: () => process.env.WHATSAPP_WEBHOOK_SECRET,
  getPortalUrl: resolvePublicPortalUrl,
  findConversation: (chatId) =>
    WhatsAppConversation.findOne({ chatId })
      .select('chatId recentHistory processedMessageIds handoffActive handoffReason')
      .lean<StoredWhatsAppSession>(),
  saveConversation: (chatId, setFields) =>
    WhatsAppConversation.findOneAndUpdate(
      { chatId },
      { $set: setFields },
      { upsert: true, returnDocument: 'after' }
    ),
  findUserByPhone: async (phoneDigits) => {
    const suffix = getPhoneSuffixForLookup(phoneDigits);
    const lookupRegex = buildPhoneLookupRegex(suffix);
    if (!lookupRegex) return null;

    // Fetch only non-sensitive identity fields and verify exact normalized match in memory
    const candidates = await User.find({
      isActive: true,
      phone: { $regex: lookupRegex },
    })
      .select('_id fullName role phone')
      .limit(10)
      .lean<MatchedUserSummary[]>();

    return candidates.find((u) => doPhonesMatch(u.phone, phoneDigits)) || null;
  },
  generateReply: generateCustomerSupportReply,
};

export function getWhatsAppStatus(_req: Request, res: Response): void {
  res.json({
    success: true,
    data: {
      configured: Boolean(process.env.WHATSAPP_WEBHOOK_SECRET?.trim()),
      channel: 'whatsapp',
      mode: 'waha-n8n',
    },
  });
}

export function createWhatsAppIncomingHandler(
  overrides?: Partial<WhatsAppControllerDependencies>
): (req: Request, res: Response) => Promise<void> {
  const deps: WhatsAppControllerDependencies = {
    ...defaultWhatsAppDeps,
    ...overrides,
  };

  return async function handleWhatsAppIncoming(req: Request, res: Response): Promise<void> {
    // 1. Fail-closed constant-time shared-secret authentication
    const headerSecret =
      req.get('x-whatsapp-secret') || req.get('x-webhook-secret') || undefined;
    const querySecret = typeof req.query?.secret === 'string' ? req.query.secret : undefined;
    const authCheck = verifyWhatsAppSecret({
      expectedSecret: deps.getWebhookSecret(),
      headerSecret,
      querySecret,
    });

    if (!authCheck.valid) {
      console.warn(`WhatsApp webhook auth failed: ${authCheck.reason}`);
      res.status(401).json({
        success: false,
        shouldReply: false,
        message: authCheck.reason || 'Unauthorized webhook request.',
      });
      return;
    }

    // 2. Ensure persistence layer is ready
    if (!deps.isDbConnected()) {
      res.status(503).json({
        success: false,
        shouldReply: false,
        message: 'Database is initializing. Please retry shortly.',
      });
      return;
    }

    // 3. Parse either raw WAHA webhook payload or simplified n8n payload
    const parsed = parseIncomingWhatsAppPayload(req.body);
    if (parsed.ignore) {
      res.json({
        success: true,
        shouldReply: false,
        ignored: true,
        reason: parsed.reason,
      });
      return;
    }

    const existing = await deps.findConversation(parsed.chatId);
    const processedIds = Array.isArray(existing?.processedMessageIds)
      ? existing.processedMessageIds
      : [];

    // 4. Deduplicate retried WAHA/n8n deliveries
    if (parsed.messageId && processedIds.includes(parsed.messageId)) {
      res.json({
        success: true,
        shouldReply: false,
        duplicate: true,
        chatId: parsed.chatId,
        session: parsed.session,
      });
      return;
    }

    const now = new Date();
    const updatedProcessedIds = parsed.messageId
      ? [...processedIds, parsed.messageId].slice(-40)
      : processedIds;

    // 5. Match incoming phone number to a registered resident/vendor/admin (non-sensitive fields only)
    let matchedUser: MatchedUserSummary | null = null;
    try {
      matchedUser = await deps.findUserByPhone(parsed.phoneNormalized);
    } catch (err) {
      console.warn('WhatsApp user phone lookup failed:', err instanceof Error ? err.message : err);
    }

    const userContext: CustomerSupportUserContext | undefined = matchedUser?.role
      ? {
          role: matchedUser.role,
          firstName: getFirstName(matchedUser.fullName),
        }
      : undefined;

    // 6. Respect handoff pause, allowing user to resume AI anytime with a simple keyword
    if (existing?.handoffActive) {
      if (isResumeAiCommand(parsed.text)) {
        await deps.saveConversation(parsed.chatId, {
          phoneNormalized: parsed.phoneNormalized,
          channel: 'whatsapp',
          sessionName: parsed.session,
          userId: matchedUser?._id ?? null,
          userRole: matchedUser?.role ?? null,
          contactName: parsed.contactName,
          handoffActive: false,
          handoffReason: '',
          processedMessageIds: updatedProcessedIds,
          lastMessageAt: now,
        });

        res.json({
          success: true,
          shouldReply: true,
          chatId: parsed.chatId,
          session: parsed.session,
          reply:
            'SmartSociety AI is active again! How can I help you with services, bookings, complaints, or community timings?',
          intent: 'ai_resumed',
          needsHumanHandoff: false,
          handoffReason: '',
          roleContext: userContext?.role || 'guest',
          aiSource: 'handoff',
        });
        return;
      }

      await deps.saveConversation(parsed.chatId, {
        phoneNormalized: parsed.phoneNormalized,
        processedMessageIds: updatedProcessedIds,
        lastMessageAt: now,
      });

      res.json({
        success: true,
        shouldReply: false,
        handoffPaused: true,
        chatId: parsed.chatId,
        session: parsed.session,
        reason: 'Conversation is paused for human support. Send "RESUME AI" to restart AI replies.',
      });
      return;
    }

    const recentHistory: CustomerSupportTurn[] = (existing?.recentHistory || [])
      .slice(-8)
      .map((turn) => ({ role: turn.role, text: turn.text }));

    // 7. Generate Gemini reply via shared SmartSociety support assistant
    const aiResult = await deps.generateReply({
      message: parsed.text,
      channel: 'whatsapp',
      hasAttachmentsOnly: parsed.hasAttachmentsOnly,
      recentHistory,
      ...(userContext ? { userContext } : {}),
    });

    // Do not fabricate AI replies or pollute history on upstream Gemini errors
    if (aiResult.aiError) {
      res.status(aiResult.aiErrorStatus || 502).json({
        success: false,
        shouldReply: false,
        chatId: parsed.chatId,
        session: parsed.session,
        message: aiResult.aiError,
        needsHumanHandoff: true,
        retryable: aiResult.retryable !== false,
      });
      return;
    }

    let finalReply = formatReplyForChannel(aiResult.reply, 'whatsapp');
    if (aiResult.needsHumanHandoff) {
      const portalUrl = deps.getPortalUrl();
      const handoffFooter = portalUrl
        ? `\n\nFor live human support, visit ${portalUrl} and click *Talk to Human Support*.\nReply *RESUME AI* anytime to restart automated replies.`
        : '\n\nFor live human support, open the SmartSociety website and click *Talk to Human Support*.\nReply *RESUME AI* anytime to restart automated replies.';
      finalReply = formatReplyForChannel(`${finalReply}${handoffFooter}`, 'whatsapp');
    }

    const updatedTurns = [
      ...recentHistory.map((turn) => ({
        role: turn.role,
        text: turn.text.slice(0, 2000),
        timestamp: now,
      })),
      {
        role: 'user' as const,
        text: (parsed.text || '[Attachment]').slice(0, 2000),
        timestamp: now,
      },
      {
        role: 'assistant' as const,
        text: finalReply.slice(0, 2000),
        timestamp: new Date(),
      },
    ].slice(-12);

    await deps.saveConversation(parsed.chatId, {
      phoneNormalized: parsed.phoneNormalized,
      channel: 'whatsapp',
      sessionName: parsed.session,
      userId: matchedUser?._id ?? null,
      userRole: matchedUser?.role ?? null,
      contactName: parsed.contactName,
      recentHistory: updatedTurns,
      processedMessageIds: updatedProcessedIds,
      handoffActive: Boolean(aiResult.needsHumanHandoff),
      handoffReason: aiResult.handoffReason || '',
      lastMessageAt: now,
    });

    res.json({
      success: true,
      shouldReply: true,
      chatId: parsed.chatId,
      session: parsed.session,
      reply: finalReply,
      intent: aiResult.intent,
      needsHumanHandoff: Boolean(aiResult.needsHumanHandoff),
      handoffReason: aiResult.handoffReason || '',
      roleContext: userContext?.role || 'guest',
      aiSource: aiResult.aiSource,
    });
  };
}

export const handleWhatsAppIncoming = createWhatsAppIncomingHandler();
