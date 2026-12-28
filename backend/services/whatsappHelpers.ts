import crypto from 'crypto';

export interface ParsedWhatsAppMessage {
  ignore: false;
  chatId: string;
  phoneNormalized: string;
  messageId: string;
  session: string;
  text: string;
  hasAttachmentsOnly: boolean;
  contactName: string;
}

export interface IgnoredWhatsAppMessage {
  ignore: true;
  reason: string;
}

export type ParseWhatsAppResult = ParsedWhatsAppMessage | IgnoredWhatsAppMessage;

const RESUME_AI_PATTERN = /^(?:resume\s*ai|\/ai|restart\s*ai|reset|start\s*over|bot)$/i;

export function isResumeAiCommand(text: string): boolean {
  return RESUME_AI_PATTERN.test(text.trim());
}

export function normalizePhoneDigits(raw: string | undefined | null): string {
  if (!raw) return '';
  const withoutSuffix = String(raw)
    .trim()
    .replace(/@(c\.us|s\.whatsapp\.net|lid|g\.us|newsletter|broadcast)$/i, '');
  return withoutSuffix.replace(/\D/g, '');
}

export function getPhoneSuffixForLookup(digits: string): string {
  if (digits.length < 7) return '';
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function doPhonesMatch(storedPhone: string | undefined | null, incomingDigits: string): boolean {
  const storedDigits = normalizePhoneDigits(storedPhone);
  if (storedDigits.length < 7 || incomingDigits.length < 7) {
    return false;
  }
  if (storedDigits === incomingDigits) {
    return true;
  }
  // Handle local vs country-code formatting (e.g. 03001234567 vs 923001234567)
  if (storedDigits.length >= 10 && incomingDigits.length >= 10) {
    return storedDigits.slice(-10) === incomingDigits.slice(-10);
  }
  return false;
}

export function verifyWhatsAppSecret(params: {
  expectedSecret: string | undefined;
  headerSecret?: string;
  querySecret?: string;
}): { valid: boolean; reason?: string } {
  const expected = params.expectedSecret?.trim() || '';
  if (!expected) {
    return { valid: false, reason: 'WHATSAPP_WEBHOOK_SECRET is not configured on the server.' };
  }

  const provided = (params.headerSecret || params.querySecret || '').trim();
  if (!provided) {
    return { valid: false, reason: 'Missing WhatsApp webhook secret header.' };
  }

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return { valid: false, reason: 'Invalid WhatsApp webhook secret.' };
  }

  if (!crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    return { valid: false, reason: 'Invalid WhatsApp webhook secret.' };
  }

  return { valid: true };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

/**
 * Supports both raw WAHA webhook payloads ({ event, session, payload })
 * and simplified n8n payloads ({ chatId, from, text, messageId, senderName, session, fromMe, hasMedia }).
 */
export function parseIncomingWhatsAppPayload(rawBody: unknown): ParseWhatsAppResult {
  const root = asRecord(rawBody);
  if (!root) {
    return { ignore: true, reason: 'Empty or invalid payload.' };
  }

  const nestedPayload = asRecord(root.payload);
  const eventName = typeof root.event === 'string' ? root.event.trim().toLowerCase() : '';

  // For raw WAHA webhooks, only handle incoming message events (not message.ack / session.status / etc.)
  if (eventName && eventName !== 'message' && eventName !== 'message.any') {
    return { ignore: true, reason: `Ignored non-message event "${eventName}".` };
  }

  const source = nestedPayload || root;
  const fromMe = Boolean(source.fromMe);
  if (fromMe) {
    return { ignore: true, reason: 'Ignored outbound message from connected WhatsApp account.' };
  }

  const rawChatId = String(source.chatId || source.from || '').trim();
  if (!rawChatId) {
    return { ignore: true, reason: 'Missing sender chatId/from field.' };
  }

  const lowerChatId = rawChatId.toLowerCase();
  if (
    lowerChatId.endsWith('@g.us') ||
    lowerChatId === 'status@broadcast' ||
    lowerChatId.endsWith('@broadcast') ||
    lowerChatId.endsWith('@newsletter')
  ) {
    return { ignore: true, reason: 'Ignored group, broadcast, status, or newsletter message.' };
  }

  const phoneNormalized = normalizePhoneDigits(source.phone ? String(source.phone) : rawChatId);
  if (phoneNormalized.length < 7) {
    return { ignore: true, reason: 'Sender phone number is invalid or too short.' };
  }

  const text = String(source.text ?? source.body ?? '').trim().slice(0, 1000);
  const hasMedia = Boolean(source.hasMedia || source.media || source.mediaUrl);
  const hasAttachmentsOnly = !text && hasMedia;

  if (!text && !hasAttachmentsOnly) {
    return { ignore: true, reason: 'Ignored empty message without text or media.' };
  }

  const dataMeta = asRecord(source._data);
  const notifyName = String(
    source.senderName ||
      source.contactName ||
      source.pushName ||
      dataMeta?.notifyName ||
      dataMeta?.pushName ||
      'WhatsApp User'
  )
    .trim()
    .slice(0, 120);

  const messageId = String(source.messageId || source.id || '').trim().slice(0, 200);
  const session = String(root.session || source.session || 'default').trim().slice(0, 80) || 'default';
  const normalizedChatId = rawChatId.includes('@') ? rawChatId : `${phoneNormalized}@c.us`;

  return {
    ignore: false,
    chatId: normalizedChatId,
    phoneNormalized,
    messageId,
    session,
    text,
    hasAttachmentsOnly,
    contactName: notifyName,
  };
}

export function buildPhoneLookupRegex(phoneSuffix: string): RegExp | null {
  if (!/^\d{7,10}$/.test(phoneSuffix)) return null;
  // Allow optional formatting separators (spaces, dashes, parens) between digits
  const pattern = phoneSuffix.split('').join('[^0-9]*') + '[^0-9]*$';
  return new RegExp(pattern);
}
