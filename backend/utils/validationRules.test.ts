import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import {
  canTransitionBookingStatus,
  detectEmergencyComplaint,
  getPasswordStrengthChecks,
  isDayAvailable,
  isSafeImageUrl,
  normalizeComplaintCategory,
  normalizeComplaintPriority,
  validatePasswordChangeInput,
  validatePasswordResetInput,
} from './validationRules';
import { rankVendors, type CandidateVendor } from '../services/recommendationService';
import { escapeHtml, shouldDeliverNotification } from '../services/emailService';
import {
  buildChatwootEventKey,
  classifyChatwootWebhookEvent,
  detectHumanHandoffRequest,
  formatReplyForChannel,
  isWithinWhatsApp24hWindow,
  parseAllowedInboxIds,
  sanitizeSafeBaseUrl,
  verifyChatwootWebhookSignature,
} from '../services/chatwootHelpers';
import {
  createChatwootWebhookHandler,
  createWebsiteAssistantHandler,
  type RawBodyRequest,
  type WebhookLogRecord,
} from '../controllers/chatwootController';
import {
  generatePasswordResetToken,
  hashPasswordResetToken,
  isWellFormedResetToken,
  resolveResetBaseUrl,
} from '../controllers/authController';
import { classifyGeminiSupportError } from '../services/aiService';
import type { Request, Response } from 'express';

test('detectEmergencyComplaint flags electrical sparks and safety hazards', () => {
  const spark = detectEmergencyComplaint('Breaker box issue', 'There are sparks coming from the electricity box.');
  assert.equal(spark.isEmergency, true);
  assert.ok(spark.matchedKeyword);

  const normal = detectEmergencyComplaint('Dim hallway light', 'One corridor bulb needs replacement.');
  assert.equal(normal.isEmergency, false);
  assert.equal(normal.matchedKeyword, null);
});

test('normalizeComplaintCategory and priority respect emergency override', () => {
  assert.equal(normalizeComplaintCategory('Water pipe leak in basement'), 'Water supply');
  assert.equal(normalizeComplaintCategory('Main gate CCTV offline'), 'Security');
  assert.equal(normalizeComplaintPriority('low', true), 'Critical');
  assert.equal(normalizeComplaintPriority('high', false), 'High');
});

test('canTransitionBookingStatus enforces role state machine', () => {
  assert.equal(canTransitionBookingStatus('Pending', 'Accepted', 'vendor'), true);
  assert.equal(canTransitionBookingStatus('Pending', 'Completed', 'vendor'), false);
  assert.equal(canTransitionBookingStatus('Accepted', 'In Progress', 'vendor'), true);
  assert.equal(canTransitionBookingStatus('In Progress', 'Completed', 'vendor'), true);
  assert.equal(canTransitionBookingStatus('Pending', 'Cancelled', 'resident'), true);
  assert.equal(canTransitionBookingStatus('In Progress', 'Cancelled', 'resident'), false);
});

test('isDayAvailable checks UTC weekday against vendor schedule', () => {
  // 2026-12-07 is a Monday
  assert.equal(isDayAvailable('2026-12-07', ['Mon', 'Tue', 'Wed']), true);
  assert.equal(isDayAvailable('2026-12-06', ['Mon', 'Tue', 'Wed']), false); // Sunday
});

test('isSafeImageUrl blocks javascript: and non-image data URIs', () => {
  assert.equal(isSafeImageUrl('https://res.cloudinary.com/demo/image/upload/sample.jpg'), true);
  assert.equal(isSafeImageUrl('/src/assets/images/test.jpg'), true);
  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('data:text/html;base64,PHNjcmlwdD4='), false);
});

test('rankVendors orders eligible vendors by category, availability, rating, jobs, and price', () => {
  const vendors: CandidateVendor[] = [
    {
      _id: 'v1',
      businessName: 'Low Rated Plumber',
      description: 'Basic plumbing',
      categoryId: 'cat-plumb',
      categoryName: 'Plumbing',
      contactPhone: '555-0101',
      contactEmail: 'v1@test.com',
      basePrice: 80,
      priceUnit: 'per visit',
      availability: { isAvailable: false, days: ['Mon'], startHour: '09:00', endHour: '17:00' },
      averageRating: 3.0,
      totalReviews: 2,
      completedJobs: 3,
      isActive: true,
    },
    {
      _id: 'v2',
      businessName: 'Top Pro Plumbing',
      description: 'Expert plumbing',
      categoryId: 'cat-plumb',
      categoryName: 'Plumbing',
      contactPhone: '555-0102',
      contactEmail: 'v2@test.com',
      basePrice: 55,
      priceUnit: 'per visit',
      availability: { isAvailable: true, days: ['Mon', 'Tue', 'Wed'], startHour: '08:00', endHour: '18:00' },
      averageRating: 4.9,
      totalReviews: 25,
      completedJobs: 42,
      isActive: true,
    },
  ];

  const ranked = rankVendors(vendors, 'cat-plumb');
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0]._id, 'v2');
  assert.ok(ranked[0].recommendationScore > ranked[1].recommendationScore);
});

test('validatePasswordChangeInput enforces current, length, difference, and confirmation checks', () => {
  assert.equal(validatePasswordChangeInput('', 'NewPass123', 'NewPass123').valid, false);
  assert.equal(validatePasswordChangeInput('OldPass123', 'short', 'short').valid, false);
  assert.equal(validatePasswordChangeInput('SamePass123', 'SamePass123', 'SamePass123').valid, false);
  assert.equal(validatePasswordChangeInput('OldPass123', 'NewPass123', 'Mismatch123').valid, false);
  assert.equal(validatePasswordChangeInput('OldPass123', 'NewPass123', 'NewPass123').valid, true);
});

test('shouldDeliverNotification defaults to ON and respects society & user opt-outs', () => {
  assert.equal(shouldDeliverNotification({}), true);
  assert.equal(shouldDeliverNotification({ societyEnabled: true, userEnabled: true }), true);
  assert.equal(shouldDeliverNotification({ societyEnabled: false, userEnabled: true }), false);
  assert.equal(shouldDeliverNotification({ societyEnabled: true, userEnabled: false }), false);
  assert.equal(escapeHtml('<script>alert("xss")</script>'), '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
});

test('verifyChatwootWebhookSignature validates HMAC signatures and blocks missing/tampered payloads', () => {
  const secret = 'super-secret-chatwoot-key';
  const rawBody = JSON.stringify({ event: 'message_created', id: 42 });
  const timestamp = '1796718000';
  const tsSig = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  const rawSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

  assert.equal(
    verifyChatwootWebhookSignature({ secret, rawBody, signatureHeader: `sha256=${tsSig}`, timestampHeader: timestamp }).valid,
    true
  );
  assert.equal(
    verifyChatwootWebhookSignature({ secret, rawBody, signatureHeader: rawSig }).valid,
    true
  );
  assert.equal(
    verifyChatwootWebhookSignature({ secret, rawBody: rawBody + 'tamper', signatureHeader: rawSig }).valid,
    false
  );
  assert.equal(
    verifyChatwootWebhookSignature({ secret: '', rawBody, signatureHeader: rawSig }).valid,
    false
  );
  assert.equal(
    verifyChatwootWebhookSignature({ secret, rawBody }).valid,
    false
  );
});

test('classifyChatwootWebhookEvent filters private notes, bot loops, human replies, handoff resume, and WhatsApp delivery events', () => {
  const allowedInboxes = parseAllowedInboxIds('1', '2');

  const incomingWeb = classifyChatwootWebhookEvent(
    {
      event: 'message_created',
      id: 1001,
      message_type: 'incoming',
      private: false,
      content: 'What plumbing services are available?',
      sender: { id: 9, type: 'contact', name: 'Ali' },
      account: { id: 1 },
      inbox: { id: 1, channel_type: 'Channel::WebWidget' },
      conversation: { id: 55, inbox_id: 1, account_id: 1, channel: 'Channel::WebWidget' },
    },
    allowedInboxes
  );
  assert.equal(incomingWeb.action, 'reply_ai');
  if (incomingWeb.action === 'reply_ai') {
    assert.equal(incomingWeb.channel, 'website');
  }

  const privateNote = classifyChatwootWebhookEvent(
    {
      event: 'message_created',
      id: 1002,
      message_type: 'outgoing',
      private: true,
      content: 'Internal note for admin',
      sender: { id: 2, type: 'user' },
      account: { id: 1 },
      conversation: { id: 55, inbox_id: 1, account_id: 1 },
    },
    allowedInboxes
  );
  assert.equal(privateNote.action, 'ignore');

  const botOutgoing = classifyChatwootWebhookEvent(
    {
      event: 'message_created',
      id: 1003,
      message_type: 'outgoing',
      private: false,
      content: 'Bot reply',
      sender: { id: 3, type: 'agent_bot' },
      account: { id: 1 },
      conversation: { id: 55, inbox_id: 1, account_id: 1 },
    },
    allowedInboxes
  );
  assert.equal(botOutgoing.action, 'ignore');

  const humanOutgoing = classifyChatwootWebhookEvent(
    {
      event: 'message_created',
      id: 1004,
      message_type: 'outgoing',
      private: false,
      content: 'Hi, Ayesha from management here.',
      sender: { id: 7, type: 'user' },
      account: { id: 1 },
      conversation: { id: 55, inbox_id: 1, account_id: 1 },
    },
    allowedInboxes
  );
  assert.equal(humanOutgoing.action, 'pause_for_human_agent');

  const resolvedConv = classifyChatwootWebhookEvent(
    {
      event: 'conversation_status_changed',
      account: { id: 1 },
      conversation: { id: 55, inbox_id: 1, account_id: 1, status: 'resolved' },
    },
    allowedInboxes
  );
  assert.equal(resolvedConv.action, 'resume_ai');

  const waDelivery = classifyChatwootWebhookEvent(
    {
      event: 'message_updated',
      id: 2001,
      status: 'delivered',
      account: { id: 1 },
      conversation: { id: 77, inbox_id: 2, account_id: 1, channel: 'Channel::Whatsapp' },
    },
    allowedInboxes
  );
  assert.equal(waDelivery.action, 'delivery_event');
  if (waDelivery.action === 'delivery_event') {
    assert.equal(waDelivery.channel, 'whatsapp');
  }
});

test('detectHumanHandoffRequest, WhatsApp formatting, 24h window, safe URL, and event keys work reliably', () => {
  assert.equal(detectHumanHandoffRequest('Can I speak to a human representative?'), true);
  assert.equal(detectHumanHandoffRequest('What are the gym timings?'), false);

  const formattedWa = formatReplyForChannel(
    'Visit [Portal](https://smartsociety.app) for **bookings**.',
    'whatsapp'
  );
  assert.equal(formattedWa, 'Visit Portal (https://smartsociety.app) for *bookings*.');

  const now = new Date('2026-12-13T12:00:00Z');
  assert.equal(isWithinWhatsApp24hWindow(new Date('2026-12-13T10:00:00Z'), now), true);
  assert.equal(isWithinWhatsApp24hWindow(new Date('2026-12-11T10:00:00Z'), now), false);

  assert.equal(sanitizeSafeBaseUrl('https://app.chatwoot.com/'), 'https://app.chatwoot.com');
  assert.equal(sanitizeSafeBaseUrl('javascript:alert(1)'), '');

  assert.equal(
    buildChatwootEventKey({ event: 'message_created', id: 999, conversation: { id: 10 } }),
    'msg_created:999'
  );
});

test('verifyChatwootWebhookSignature supports query secret/token and rejects invalid or missing secrets', () => {
  const secret = 'agent-bot-webhook-secret';
  const rawBody = JSON.stringify({ event: 'message_created', id: 77 });

  assert.equal(
    verifyChatwootWebhookSignature({ secret, rawBody, querySecret: secret }).valid,
    true
  );
  assert.equal(
    verifyChatwootWebhookSignature({ secret, rawBody, queryToken: secret }).valid,
    true
  );
  assert.equal(
    verifyChatwootWebhookSignature({ secret, rawBody, querySecret: 'wrong-secret' }).valid,
    false
  );
  assert.equal(
    verifyChatwootWebhookSignature({ secret, rawBody, queryToken: 'wrong-token' }).valid,
    false
  );
  assert.equal(
    verifyChatwootWebhookSignature({ secret: '', rawBody, querySecret: secret }).valid,
    false
  );

  // Chatwoot v4.20+ Agent Bots send X-Chatwoot-Signature signed with a hidden auto-generated secret
  const hiddenBotSig = `sha256=${crypto.createHmac('sha256', 'chatwoot-hidden-bot-secret').update(rawBody).digest('hex')}`;
  assert.equal(
    verifyChatwootWebhookSignature({
      secret,
      rawBody,
      signatureHeader: hiddenBotSig,
      querySecret: secret,
    }).valid,
    true
  );
  assert.equal(
    verifyChatwootWebhookSignature({
      secret,
      rawBody,
      signatureHeader: hiddenBotSig,
      queryToken: secret,
    }).valid,
    true
  );
  assert.equal(
    verifyChatwootWebhookSignature({
      secret,
      rawBody,
      signatureHeader: hiddenBotSig,
      querySecret: 'wrong-secret',
    }).valid,
    false
  );
});

function createMockWebhookReqRes(opts: {
  body?: Record<string, unknown>;
  headers?: Record<string, string>;
  query?: Record<string, unknown>;
}) {
  const headersLower = Object.fromEntries(
    Object.entries(opts.headers || {}).map(([k, v]) => [k.toLowerCase(), v])
  );
  const req = {
    body: opts.body || {},
    rawBody: Buffer.from(JSON.stringify(opts.body || {}), 'utf8'),
    query: opts.query || {},
    get(name: string) {
      return headersLower[name.toLowerCase()];
    },
  } as unknown as RawBodyRequest;

  let statusCode = 200;
  let jsonBody: unknown = null;
  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      jsonBody = payload;
      return this;
    },
  } as unknown as Response;

  return {
    req,
    res,
    getStatus: () => statusCode,
    getBody: () => jsonBody as Record<string, unknown>,
  };
}

test('handleChatwootWebhook enforces query-token/HMAC auth, account/inbox validation, deduplication, and async AI replies', async () => {
  const secret = 'chatwoot-cloud-bot-secret';
  const basePayload = {
    event: 'message_created',
    id: 5001,
    message_type: 'incoming',
    private: false,
    content: 'What plumbing vendors are available today?',
    sender: { id: 12, type: 'contact', name: 'Resident Ali' },
    account: { id: 10 },
    inbox: { id: 3, channel_type: 'Channel::WebWidget' },
    conversation: { id: 88, inbox_id: 3, account_id: 10, channel: 'Channel::WebWidget' },
  };

  const baseConfig = () => ({
    baseUrl: 'https://app.chatwoot.com',
    accountId: 10,
    websiteToken: 'web-token',
    agentBotToken: 'bot-token',
    webhookSecret: secret,
    allowedInboxIds: [3],
    supportTeamId: 4,
    identitySecret: '',
  });

  // 1. Missing server secret -> 401
  {
    const handler = createChatwootWebhookHandler({
      isDbConnected: () => true,
      getConfig: () => ({ ...baseConfig(), webhookSecret: '' }),
    });
    const ctx = createMockWebhookReqRes({ body: basePayload, query: { secret } });
    await handler(ctx.req, ctx.res);
    assert.equal(ctx.getStatus(), 401);
  }

  // 2. Invalid query token -> 401
  {
    const handler = createChatwootWebhookHandler({
      isDbConnected: () => true,
      getConfig: baseConfig,
    });
    const ctx = createMockWebhookReqRes({ body: basePayload, query: { token: 'bad-token' } });
    await handler(ctx.req, ctx.res);
    assert.equal(ctx.getStatus(), 401);
  }

  // 3. Account or inbox mismatch -> ignored (200) without touching DB or AI
  {
    let dbCreated = false;
    const handler = createChatwootWebhookHandler({
      isDbConnected: () => true,
      getConfig: baseConfig,
      createWebhookEvent: async () => {
        dbCreated = true;
        return { status: 'processing', save: async () => {} };
      },
    });
    const wrongAccountCtx = createMockWebhookReqRes({
      body: { ...basePayload, account: { id: 99 }, conversation: { ...basePayload.conversation, account_id: 99 } },
      query: { secret },
    });
    await handler(wrongAccountCtx.req, wrongAccountCtx.res);
    assert.equal(wrongAccountCtx.getStatus(), 200);
    assert.equal(wrongAccountCtx.getBody().ignored, true);
    assert.equal(dbCreated, false);
  }

  // 4. Duplicate event -> 200 duplicate:true and no AI call
  {
    let aiCalled = false;
    const handler = createChatwootWebhookHandler({
      isDbConnected: () => true,
      getConfig: baseConfig,
      createWebhookEvent: async () => {
        const dupErr = Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
        throw dupErr;
      },
      generateReply: async () => {
        aiCalled = true;
        return {
          reply: 'unused',
          intent: 'general',
          confidence: 1,
          needsHumanHandoff: false,
          handoffReason: '',
          aiSource: 'gemini',
        };
      },
    });
    const ctx = createMockWebhookReqRes({ body: basePayload, query: { token: secret } });
    await handler(ctx.req, ctx.res);
    assert.equal(ctx.getStatus(), 200);
    assert.equal(ctx.getBody().duplicate, true);
    assert.equal(aiCalled, false);
  }

  // 5. Async processing: returns HTTP 200 immediately before deferred AI resolves, then delivers reply
  {
    let releaseAi!: () => void;
    const aiGate = new Promise<void>((resolve) => {
      releaseAi = resolve;
    });
    let aiStarted = false;
    let sentMessage = '';
    let upsertedState: Record<string, unknown> | null = null;
    let bgTask: Promise<void> | undefined;
    const webhookLog: WebhookLogRecord = {
      status: 'processing',
      reason: '',
      save: async () => webhookLog,
    };

    const handler = createChatwootWebhookHandler({
      isDbConnected: () => true,
      getConfig: baseConfig,
      createWebhookEvent: async () => webhookLog,
      findConversationState: async () => null,
      upsertConversationState: async (_id, fields) => {
        upsertedState = fields;
        return fields;
      },
      generateReply: async () => {
        aiStarted = true;
        await aiGate;
        return {
          reply: 'Plumbing vendors are available from 08:00-18:00.',
          intent: 'services',
          confidence: 0.95,
          needsHumanHandoff: false,
          handoffReason: '',
          aiSource: 'gemini',
        };
      },
      sendPublicMessage: async (params) => {
        sentMessage = params.content;
        return { ok: true, messageId: 8801 };
      },
      onBackgroundTask: (p) => {
        bgTask = p;
      },
    });

    const ctx = createMockWebhookReqRes({ body: basePayload, query: { secret } });
    await handler(ctx.req, ctx.res);

    // HTTP 200 must return immediately without waiting for AI
    assert.equal(ctx.getStatus(), 200);
    assert.equal(ctx.getBody().accepted, true);
    assert.equal(sentMessage, '');
    assert.equal(aiStarted, false);
    assert.ok(bgTask);

    releaseAi();
    await bgTask;

    assert.equal(aiStarted, true);
    assert.equal(sentMessage, 'Plumbing vendors are available from 08:00-18:00.');
    assert.equal(webhookLog.status, 'processed');
    assert.ok(upsertedState);
  }

  // 6. Existing HMAC header still works and async failures preserve failed webhookLog record
  {
    const timestamp = '1796718000';
    const rawBody = JSON.stringify(basePayload);
    const sig = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
    let bgTask: Promise<void> | undefined;
    const webhookLog: WebhookLogRecord = {
      status: 'processing',
      reason: '',
      save: async () => webhookLog,
    };

    const handler = createChatwootWebhookHandler({
      isDbConnected: () => true,
      getConfig: baseConfig,
      createWebhookEvent: async () => webhookLog,
      findConversationState: async () => null,
      generateReply: async () => {
        throw new Error('Simulated async failure');
      },
      onBackgroundTask: (p) => {
        bgTask = p;
      },
    });

    const ctx = createMockWebhookReqRes({
      body: basePayload,
      headers: {
        'x-chatwoot-signature': `sha256=${sig}`,
        'x-chatwoot-timestamp': timestamp,
      },
    });
    await handler(ctx.req, ctx.res);
    assert.equal(ctx.getStatus(), 200);
    assert.equal(ctx.getBody().accepted, true);
    assert.ok(bgTask);
    await bgTask;

    assert.equal(webhookLog.status, 'failed');
    assert.match(String(webhookLog.reason), /Simulated async failure/);
  }
});

test('classifyGeminiSupportError maps timeout, quota, missing key, and auth errors cleanly', () => {
  const timeout = classifyGeminiSupportError('AI request timed out');
  assert.equal(timeout.statusCode, 504);
  assert.equal(timeout.retryable, true);

  const quota = classifyGeminiSupportError('429 RESOURCE_EXHAUSTED');
  assert.equal(quota.statusCode, 429);
  assert.equal(quota.retryable, true);

  const missingKey = classifyGeminiSupportError('GEMINI_API_KEY is not configured on the server.');
  assert.equal(missingKey.statusCode, 503);
  assert.equal(missingKey.retryable, false);

  const invalidKey = classifyGeminiSupportError('403 PERMISSION_DENIED API_KEY_INVALID');
  assert.equal(invalidKey.statusCode, 503);
  assert.equal(invalidKey.retryable, false);

  const modelMissing = classifyGeminiSupportError('404 NOT_FOUND');
  assert.equal(modelMissing.statusCode, 502);
  assert.equal(modelMissing.retryable, false);

  const busy = classifyGeminiSupportError('503 UNAVAILABLE');
  assert.equal(busy.statusCode, 503);
  assert.equal(busy.retryable, true);
});

test('createWebsiteAssistantHandler preserves resident/vendor context, history, and graceful error escalation', async () => {
  // 1. Authenticated resident -> loads stored history, sends role context, persists new turn
  {
    let capturedRole = '';
    let capturedFirstName = '';
    let capturedHistoryLen = 0;
    let savedTurns = 0;
    let savedRole = '';

    const handler = createWebsiteAssistantHandler({
      isDbConnected: () => true,
      extractUserId: () => '507f1f77bcf86cd799439011',
      findUserSummary: async () => ({ fullName: 'Ayesha Khan', role: 'resident' }),
      findSession: async () => ({
        recentHistory: [
          { role: 'user', text: 'What plumbing vendors exist?' },
          { role: 'assistant', text: 'Top Pro Plumbing is available.' },
        ],
        handoffActive: false,
        handoffReason: '',
      }),
      saveSession: async (params) => {
        savedRole = params.userRole;
        savedTurns = params.recentHistory.length;
      },
      generateReply: async (params) => {
        capturedRole = params.userContext?.role || '';
        capturedFirstName = params.userContext?.firstName || '';
        capturedHistoryLen = params.recentHistory?.length || 0;
        return {
          reply: 'Go to Resident Portal -> Service Marketplace to book Top Pro Plumbing.',
          intent: 'booking_help',
          confidence: 0.94,
          needsHumanHandoff: false,
          handoffReason: '',
          aiSource: 'gemini',
        };
      },
    });

    const ctx = createMockWebhookReqRes({ body: { message: 'How do I book them?' } });
    await handler(ctx.req as unknown as Request, ctx.res);

    assert.equal(ctx.getStatus(), 200);
    assert.equal(capturedRole, 'resident');
    assert.equal(capturedFirstName, 'Ayesha');
    assert.equal(capturedHistoryLen, 2);
    assert.equal(savedRole, 'resident');
    assert.equal(savedTurns, 4);
    const data = ctx.getBody().data as Record<string, unknown>;
    assert.equal(data.roleContext, 'resident');
    assert.equal(data.offerHumanSupport, false);
  }

  // 2. Vendor timeout error -> returns 504 with offerHumanSupport:true and does not persist error turn
  {
    let saveCalled = false;
    const handler = createWebsiteAssistantHandler({
      isDbConnected: () => true,
      extractUserId: () => '507f1f77bcf86cd799439022',
      findUserSummary: async () => ({ fullName: 'Bilal Electric', role: 'vendor' }),
      findSession: async () => null,
      saveSession: async () => {
        saveCalled = true;
      },
      generateReply: async () => ({
        reply: 'Fallback text not used on error',
        intent: 'ai_error_handoff',
        confidence: 0,
        needsHumanHandoff: true,
        handoffReason: 'Gemini API request failed or timed out.',
        aiSource: 'handoff',
        aiError: 'The AI assistant took too long to respond. Please retry or talk to human support.',
        aiErrorStatus: 504,
        retryable: true,
      }),
    });

    const ctx = createMockWebhookReqRes({ body: { message: 'Where are my jobs?' } });
    await handler(ctx.req as unknown as Request, ctx.res);

    assert.equal(ctx.getStatus(), 504);
    assert.equal(ctx.getBody().success, false);
    assert.equal(ctx.getBody().offerHumanSupport, true);
    assert.equal(ctx.getBody().retryable, true);
    assert.equal(saveCalled, false);
  }

  // 3. Guest user -> uses sanitized client history and skips DB session persistence
  {
    let saveCalled = false;
    let receivedHistoryLen = 0;
    const handler = createWebsiteAssistantHandler({
      isDbConnected: () => true,
      extractUserId: () => undefined,
      saveSession: async () => {
        saveCalled = true;
      },
      generateReply: async (params) => {
        receivedHistoryLen = params.recentHistory?.length || 0;
        assert.equal(params.userContext, undefined);
        return {
          reply: 'Our gym opens from 6 AM to 10 PM.',
          intent: 'directory',
          confidence: 0.9,
          needsHumanHandoff: false,
          handoffReason: '',
          aiSource: 'gemini',
        };
      },
    });

    const ctx = createMockWebhookReqRes({
      body: {
        message: 'And on weekends?',
        history: [{ role: 'user', text: 'What are gym hours?' }],
      },
    });
    await handler(ctx.req as unknown as Request, ctx.res);

    assert.equal(ctx.getStatus(), 200);
    assert.equal(receivedHistoryLen, 1);
    assert.equal(saveCalled, false);
    const data = ctx.getBody().data as Record<string, unknown>;
    assert.equal(data.roleContext, 'guest');
  }

  // 4. DB disconnected -> 503 with offerHumanSupport:true
  {
    const handler = createWebsiteAssistantHandler({
      isDbConnected: () => false,
    });
    const ctx = createMockWebhookReqRes({ body: { message: 'Hello' } });
    await handler(ctx.req as unknown as Request, ctx.res);
    assert.equal(ctx.getStatus(), 503);
    assert.equal(ctx.getBody().offerHumanSupport, true);
  }
});

test('validatePasswordResetInput enforces strong password requirements and matching confirmation', () => {
  assert.equal(validatePasswordResetInput('', '').valid, false);
  assert.equal(validatePasswordResetInput('Short1A', 'Short1A').valid, false);
  assert.equal(validatePasswordResetInput('alllower123', 'alllower123').valid, false);
  assert.equal(validatePasswordResetInput('ALLUPPER123', 'ALLUPPER123').valid, false);
  assert.equal(validatePasswordResetInput('NoNumbersHere', 'NoNumbersHere').valid, false);
  assert.equal(validatePasswordResetInput('StrongPass1', 'DifferentPass1').valid, false);
  assert.equal(validatePasswordResetInput('StrongPass1', 'StrongPass1').valid, true);

  const checks = getPasswordStrengthChecks('StrongPass1');
  assert.deepEqual(checks, {
    minLength: true,
    hasUppercase: true,
    hasLowercase: true,
    hasNumber: true,
  });
});

test('password reset tokens are unique, SHA-256 hashed, validated, and base URL ignores untrusted origins', () => {
  const first = generatePasswordResetToken();
  const second = generatePasswordResetToken();

  assert.notEqual(first.rawToken, second.rawToken);
  assert.notEqual(first.rawToken, first.tokenHash);
  assert.equal(first.tokenHash, hashPasswordResetToken(first.rawToken));
  assert.equal(isWellFormedResetToken(first.rawToken), true);
  assert.equal(isWellFormedResetToken('short-token'), false);
  assert.equal(isWellFormedResetToken('z'.repeat(64)), false);

  const savedAppUrl = process.env.APP_URL;
  const savedFrontendUrl = process.env.FRONTEND_URL;
  const savedAzureHost = process.env.WEBSITE_HOSTNAME;
  try {
    delete process.env.APP_URL;
    delete process.env.FRONTEND_URL;
    delete process.env.WEBSITE_HOSTNAME;

    // Untrusted external Origin must be ignored
    assert.equal(resolveResetBaseUrl('https://evil.example'), 'http://localhost:3000');

    // Local dev origin is allowed when APP_URL is unset
    assert.equal(resolveResetBaseUrl('http://localhost:5173'), 'http://localhost:5173');

    // Azure WEBSITE_HOSTNAME is used automatically when APP_URL is unset
    process.env.WEBSITE_HOSTNAME = 'smartsociety-demo.westus3-01.azurewebsites.net';
    assert.equal(resolveResetBaseUrl('https://evil.example'), 'https://smartsociety-demo.westus3-01.azurewebsites.net');

    // Explicit APP_URL takes priority
    process.env.APP_URL = 'https://portal.smartsociety.edu/';
    assert.equal(resolveResetBaseUrl('https://evil.example'), 'https://portal.smartsociety.edu');
  } finally {
    if (savedAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = savedAppUrl;
    if (savedFrontendUrl === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = savedFrontendUrl;
    if (savedAzureHost === undefined) delete process.env.WEBSITE_HOSTNAME;
    else process.env.WEBSITE_HOSTNAME = savedAzureHost;
  }
});



