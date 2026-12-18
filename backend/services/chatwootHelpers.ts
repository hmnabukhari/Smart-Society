import crypto from 'crypto';

export type ChatwootChannelType = 'website' | 'whatsapp' | 'other';

export interface ChatwootWebhookPayload {
  event?: string;
  id?: number;
  message_type?: string | number;
  private?: boolean;
  content?: string | null;
  status?: string;
  sender?: {
    id?: number;
    type?: string;
    name?: string;
    phone_number?: string;
  };
  account?: {
    id?: number;
  };
  inbox?: {
    id?: number;
    channel_type?: string;
  };
  conversation?: {
    id?: number;
    inbox_id?: number;
    account_id?: number;
    status?: string;
    channel?: string;
    updated_at?: string | number;
    assignee_id?: number | null;
    meta?: {
      assignee?: { id?: number; name?: string } | null;
      sender?: {
        id?: number;
        name?: string;
        phone_number?: string;
      };
    };
    contact_inbox?: {
      source_id?: string;
    };
  };
  attachments?: Array<{ id?: number; file_type?: string }>;
  content_attributes?: Record<string, unknown>;
  changed_attributes?: Array<Record<string, { previous_value?: unknown; current_value?: unknown }>>;
  created_at?: string | number;
  updated_at?: string | number;
}

export type ClassifiedChatwootAction =
  | {
      action: 'reply_ai';
      accountId: number;
      conversationId: number;
      inboxId?: number;
      messageId?: number;
      content: string;
      hasAttachmentsOnly: boolean;
      channel: ChatwootChannelType;
      contactId?: number;
      contactName: string;
      contactPhone: string;
    }
  | {
      action: 'pause_for_human_agent';
      accountId: number;
      conversationId: number;
      inboxId?: number;
      assignedAgentId?: number | null;
      channel: ChatwootChannelType;
      reason: string;
    }
  | {
      action: 'resume_ai';
      accountId: number;
      conversationId: number;
      inboxId?: number;
      channel: ChatwootChannelType;
      reason: string;
    }
  | {
      action: 'delivery_event';
      accountId: number;
      conversationId: number;
      messageId?: number;
      deliveryStatus: string;
      channel: ChatwootChannelType;
    }
  | {
      action: 'ignore';
      reason: string;
    };

export function sanitizeSafeBaseUrl(rawUrl: string | undefined | null): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function parseAllowedInboxIds(...rawValues: Array<string | undefined | null>): number[] {
  const ids = new Set<number>();
  for (const raw of rawValues) {
    if (!raw) continue;
    for (const part of raw.split(',')) {
      const parsed = Number(part.trim());
      if (Number.isInteger(parsed) && parsed > 0) {
        ids.add(parsed);
      }
    }
  }
  return Array.from(ids);
}

function timingSafeHexOrStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyChatwootWebhookSignature(params: {
  secret: string | undefined | null;
  rawBody: Buffer | string;
  signatureHeader?: string | undefined;
  timestampHeader?: string | undefined;
  directSecretHeader?: string | undefined;
  querySecret?: string | undefined;
  queryToken?: string | undefined;
}): { valid: boolean; reason?: string } {
  const secret = params.secret?.trim() || '';
  if (!secret) {
    return { valid: false, reason: 'Webhook secret is not configured on the server.' };
  }

  const rawBuf = Buffer.isBuffer(params.rawBody)
    ? params.rawBody
    : Buffer.from(params.rawBody || '', 'utf8');

  let lastFailureReason: string | undefined;

  if (params.signatureHeader) {
    const cleanedSig = params.signatureHeader.trim().replace(/^sha256=/i, '').toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(cleanedSig)) {
      lastFailureReason = 'Malformed webhook HMAC signature format.';
    } else {
      const candidates: string[] = [];
      if (params.timestampHeader?.trim()) {
        const signedPayload = `${params.timestampHeader.trim()}.${rawBuf.toString('utf8')}`;
        candidates.push(crypto.createHmac('sha256', secret).update(signedPayload, 'utf8').digest('hex'));
      }
      candidates.push(crypto.createHmac('sha256', secret).update(rawBuf).digest('hex'));

      const matched = candidates.some((expected) => timingSafeHexOrStringEqual(cleanedSig, expected));
      if (matched) {
        return { valid: true };
      }
      lastFailureReason = 'Invalid webhook HMAC signature.';
    }
  }

  if (params.directSecretHeader) {
    const cleanedDirect = params.directSecretHeader.trim().replace(/^Bearer\s+/i, '');
    if (timingSafeHexOrStringEqual(cleanedDirect, secret)) {
      return { valid: true };
    }
    lastFailureReason = 'Invalid webhook secret header.';
  }

  const candidateQuerySecret =
    typeof params.querySecret === 'string' && params.querySecret.length > 0
      ? params.querySecret
      : typeof params.queryToken === 'string' && params.queryToken.length > 0
      ? params.queryToken
      : undefined;

  if (candidateQuerySecret !== undefined) {
    const cleanedQuery = candidateQuerySecret.trim();
    if (cleanedQuery && timingSafeHexOrStringEqual(cleanedQuery, secret)) {
      return { valid: true };
    }
    lastFailureReason = 'Invalid webhook secret token.';
  }

  return { valid: false, reason: lastFailureReason || 'Missing webhook signature or secret token.' };
}

export function detectChatwootChannel(payload: ChatwootWebhookPayload): ChatwootChannelType {
  const rawChannel = String(
    payload.conversation?.channel || payload.inbox?.channel_type || ''
  ).toLowerCase();

  if (rawChannel.includes('whatsapp')) {
    return 'whatsapp';
  }
  if (rawChannel.includes('webwidget') || rawChannel.includes('web') || rawChannel.includes('api')) {
    return 'website';
  }
  return 'other';
}

const HUMAN_HANDOFF_PATTERNS = [
  /\b(talk|speak|connect|transfer|chat)\s+(to|with)\s+(a\s+)?(human|agent|person|representative|support|staff|manager|admin|operator)\b/i,
  /\b(human\s+agent|live\s+agent|real\s+person|customer\s+service\s+rep|support\s+team|escalate)\b/i,
  /^(agent|human|representative|helpdesk|support)$/i,
];

export function detectHumanHandoffRequest(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return HUMAN_HANDOFF_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function buildChatwootEventKey(payload: ChatwootWebhookPayload): string {
  const event = String(payload.event || 'unknown').trim();
  const convId = payload.conversation?.id ?? 'na';
  const msgId = payload.id ?? 'na';

  if (event === 'message_created' && payload.id) {
    return `msg_created:${payload.id}`;
  }
  if (event === 'message_updated' && payload.id) {
    const status = String(payload.status || 'updated');
    return `msg_updated:${payload.id}:${status}`;
  }
  const convStatus = String(payload.conversation?.status || 'na');
  const assigneeId =
    payload.conversation?.assignee_id ?? payload.conversation?.meta?.assignee?.id ?? 'none';
  const updatedAt = payload.conversation?.updated_at ?? payload.updated_at ?? payload.created_at ?? '';
  return `conv:${convId}:${event}:${convStatus}:${assigneeId}:${updatedAt}:${msgId}`;
}

export function classifyChatwootWebhookEvent(
  payload: ChatwootWebhookPayload,
  allowedInboxIds: number[] = [],
  expectedAccountId?: number
): ClassifiedChatwootAction {
  const event = String(payload.event || '').trim();
  const accountId = Number(payload.account?.id ?? payload.conversation?.account_id ?? 0);
  const conversationId = Number(payload.conversation?.id ?? 0);
  const inboxIdRaw = payload.inbox?.id ?? payload.conversation?.inbox_id;
  const inboxId = inboxIdRaw !== undefined ? Number(inboxIdRaw) : undefined;
  const channel = detectChatwootChannel(payload);

  if (!conversationId || !accountId) {
    return { action: 'ignore', reason: 'Missing account or conversation identifier.' };
  }

  if (expectedAccountId && expectedAccountId > 0 && accountId !== expectedAccountId) {
    return { action: 'ignore', reason: `Account ${accountId} does not match configured Chatwoot account.` };
  }

  if (allowedInboxIds.length > 0 && (!inboxId || Number.isNaN(inboxId) || !allowedInboxIds.includes(inboxId))) {
    return {
      action: 'ignore',
      reason: inboxId ? `Inbox ${inboxId} is not configured for AI handling.` : 'Missing inbox identifier for AI handling.',
    };
  }

  if (event === 'message_updated') {
    const deliveryStatus = String(payload.status || '').toLowerCase();
    return {
      action: 'delivery_event',
      accountId,
      conversationId,
      messageId: payload.id ? Number(payload.id) : undefined,
      deliveryStatus: deliveryStatus || 'updated',
      channel,
    };
  }

  if (event === 'conversation_status_changed' || event === 'conversation_updated') {
    const status = String(payload.conversation?.status || '').toLowerCase();
    const assigneeId =
      payload.conversation?.assignee_id ?? payload.conversation?.meta?.assignee?.id ?? null;

    const statusChange = payload.changed_attributes?.find((c) => 'status' in c)?.status;
    const prevStatus = String(statusChange?.previous_value || '').toLowerCase();
    const nextStatus = String(statusChange?.current_value || status).toLowerCase();

    if (nextStatus === 'resolved') {
      return {
        action: 'resume_ai',
        accountId,
        conversationId,
        inboxId,
        channel,
        reason: 'Conversation resolved; AI assistant re-armed for future inquiries.',
      };
    }

    if (nextStatus === 'pending' && prevStatus === 'open' && !assigneeId) {
      return {
        action: 'resume_ai',
        accountId,
        conversationId,
        inboxId,
        channel,
        reason: 'Conversation returned to bot pending queue.',
      };
    }

    if (assigneeId) {
      return {
        action: 'pause_for_human_agent',
        accountId,
        conversationId,
        inboxId,
        assignedAgentId: Number(assigneeId),
        channel,
        reason: `Conversation assigned to human agent #${assigneeId}.`,
      };
    }

    return { action: 'ignore', reason: `Conversation status "${nextStatus}" requires no AI action.` };
  }

  if (event !== 'message_created') {
    return { action: 'ignore', reason: `Unsupported event "${event || 'unknown'}".` };
  }

  // Private internal agent notes must never trigger automated replies
  if (payload.private === true) {
    return { action: 'ignore', reason: 'Private note ignored.' };
  }

  const rawMsgType = payload.message_type;
  const isIncoming = rawMsgType === 'incoming' || rawMsgType === 0;
  const isOutgoing = rawMsgType === 'outgoing' || rawMsgType === 1;
  const senderType = String(payload.sender?.type || '').toLowerCase();

  // If a human agent (type "user") sends a public outgoing reply, pause AI immediately
  if (isOutgoing) {
    if (senderType === 'user') {
      return {
        action: 'pause_for_human_agent',
        accountId,
        conversationId,
        inboxId,
        assignedAgentId: payload.sender?.id ? Number(payload.sender.id) : null,
        channel,
        reason: 'Human agent replied publicly; pausing AI responses.',
      };
    }
    return { action: 'ignore', reason: 'Outgoing bot/system message ignored.' };
  }

  if (!isIncoming) {
    return { action: 'ignore', reason: `Non-incoming message_type "${String(rawMsgType)}" ignored.` };
  }

  if (senderType === 'agent_bot' || senderType === 'user') {
    return { action: 'ignore', reason: `Sender type "${senderType}" ignored.` };
  }

  const content = String(payload.content || '').trim();
  const hasAttachmentsOnly = !content && Array.isArray(payload.attachments) && payload.attachments.length > 0;
  if (!content && !hasAttachmentsOnly) {
    return { action: 'ignore', reason: 'Empty message with no text or attachments ignored.' };
  }

  const contact = payload.conversation?.meta?.sender;
  return {
    action: 'reply_ai',
    accountId,
    conversationId,
    inboxId,
    messageId: payload.id ? Number(payload.id) : undefined,
    content,
    hasAttachmentsOnly,
    channel,
    contactId: payload.sender?.id ?? contact?.id,
    contactName: String(payload.sender?.name || contact?.name || 'Resident / Visitor').trim(),
    contactPhone: String(
      payload.sender?.phone_number ||
        contact?.phone_number ||
        payload.conversation?.contact_inbox?.source_id ||
        ''
    ).trim(),
  };
}

export function formatReplyForChannel(text: string, channel: ChatwootChannelType): string {
  const cleaned = text.trim();
  if (channel !== 'whatsapp') {
    return cleaned;
  }

  // Convert markdown links [Label](https://...) -> Label (https://...) and trim HTML tags for WhatsApp
  const waFriendly = cleaned
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1 ($2)')
    .replace(/<[^>]+>/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '*$1*');

  if (waFriendly.length <= 1400) {
    return waFriendly;
  }
  return `${waFriendly.slice(0, 1360).trimEnd()}\n\n(Reply continues—ask if you need more details.)`;
}

export function isWithinWhatsApp24hWindow(
  lastInboundAt: Date | string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!lastInboundAt) return false;
  const ts = new Date(lastInboundAt).getTime();
  if (Number.isNaN(ts)) return false;
  const diffMs = now.getTime() - ts;
  return diffMs >= 0 && diffMs <= 24 * 60 * 60 * 1000;
}
