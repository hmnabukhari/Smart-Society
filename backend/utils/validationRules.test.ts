import test from 'node:test';
import assert from 'node:assert/strict';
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
