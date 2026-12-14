import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import {
  canTransitionBookingStatus,
  detectEmergencyComplaint,
  isDayAvailable,
  isSafeImageUrl,
  normalizeComplaintCategory,
  normalizeComplaintPriority,
  validatePasswordChangeInput,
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

