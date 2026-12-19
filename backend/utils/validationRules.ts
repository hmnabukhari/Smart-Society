import type { BookingStatus } from '../models/Booking';
import type { ComplaintCategory, ComplaintPriority, ComplaintStatus } from '../models/Complaint';
import type { UserRole } from '../models/User';

export const COMPLAINT_CATEGORIES: ComplaintCategory[] = [
  'Water supply',
  'Electricity',
  'Security',
  'Waste management',
  'Road maintenance',
  'Noise',
  'General maintenance',
];

export const COMPLAINT_PRIORITIES: ComplaintPriority[] = ['Low', 'Medium', 'High', 'Critical'];

export const COMPLAINT_STATUSES: ComplaintStatus[] = [
  'Submitted',
  'Under Review',
  'Assigned',
  'In Progress',
  'Resolved',
  'Closed',
];

const EMERGENCY_KEYWORDS = [
  'spark',
  'sparks',
  'fire',
  'smoke',
  'burning',
  'short circuit',
  'gas leak',
  'electrocut',
  'live wire',
  'explosion',
  'flood',
  'flooding',
  'collapse',
  'burst main',
  'intruder',
  'break-in',
];

export function detectEmergencyComplaint(title: string, description: string): {
  isEmergency: boolean;
  matchedKeyword: string | null;
} {
  const combined = `${title} ${description}`.toLowerCase();
  for (const keyword of EMERGENCY_KEYWORDS) {
    if (combined.includes(keyword)) {
      return { isEmergency: true, matchedKeyword: keyword };
    }
  }
  return { isEmergency: false, matchedKeyword: null };
}

export function normalizeComplaintCategory(raw: string): ComplaintCategory {
  const value = raw.trim().toLowerCase();
  if (value.includes('water') || value.includes('plumb') || value.includes('leak')) {
    return 'Water supply';
  }
  if (value.includes('electr') || value.includes('power') || value.includes('spark') || value.includes('light')) {
    return 'Electricity';
  }
  if (value.includes('secur') || value.includes('gate') || value.includes('cctv') || value.includes('guard')) {
    return 'Security';
  }
  if (value.includes('waste') || value.includes('garbage') || value.includes('trash') || value.includes('clean')) {
    return 'Waste management';
  }
  if (value.includes('road') || value.includes('pothole') || value.includes('pavement') || value.includes('parking')) {
    return 'Road maintenance';
  }
  if (value.includes('noise') || value.includes('loud') || value.includes('party')) {
    return 'Noise';
  }
  const exact = COMPLAINT_CATEGORIES.find((cat) => cat.toLowerCase() === value);
  return exact ?? 'General maintenance';
}

export function normalizeComplaintPriority(raw: string, isEmergency: boolean): ComplaintPriority {
  if (isEmergency) {
    return 'Critical';
  }
  const value = raw.trim().toLowerCase();
  if (value === 'critical' || value === 'urgent') return 'Critical';
  if (value === 'high') return 'High';
  if (value === 'low') return 'Low';
  return 'Medium';
}

const VENDOR_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  Pending: ['Accepted', 'Rejected'],
  Accepted: ['In Progress', 'Completed'],
  'In Progress': ['Completed'],
  Rejected: [],
  Completed: [],
  Cancelled: [],
};

const RESIDENT_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  Pending: ['Cancelled'],
  Accepted: ['Cancelled'],
  'In Progress': [],
  Rejected: [],
  Completed: [],
  Cancelled: [],
};

export function canTransitionBookingStatus(
  current: BookingStatus,
  next: BookingStatus,
  role: UserRole
): boolean {
  if (role === 'admin') {
    return current !== next;
  }
  if (role === 'vendor') {
    return VENDOR_TRANSITIONS[current]?.includes(next) ?? false;
  }
  if (role === 'resident') {
    return RESIDENT_TRANSITIONS[current]?.includes(next) ?? false;
  }
  return false;
}

export function isDayAvailable(scheduledDate: string, availableDays: string[]): boolean {
  const parsed = new Date(`${scheduledDate}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const day = dayNames[parsed.getUTCDay()];
  return availableDays.includes(day);
}

export function isSafeImageUrl(url: string | undefined | null): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 2_800_000;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validatePasswordChangeInput(
  currentPassword: string,
  newPassword: string,
  confirmPassword?: string
): { valid: boolean; message?: string } {
  if (!currentPassword) {
    return { valid: false, message: 'Current password is required.' };
  }
  if (!newPassword || newPassword.length < 6) {
    return { valid: false, message: 'New password must be at least 6 characters.' };
  }
  if (newPassword.length > 128) {
    return { valid: false, message: 'New password must not exceed 128 characters.' };
  }
  if (newPassword === currentPassword) {
    return { valid: false, message: 'New password must be different from your current password.' };
  }
  if (confirmPassword !== undefined && newPassword !== confirmPassword) {
    return { valid: false, message: 'New password and confirmation do not match.' };
  }
  return { valid: true };
}

export function getPasswordStrengthChecks(password: string): {
  minLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
} {
  return {
    minLength: password.length >= 8,
    hasUppercase: /[A-Z]/.test(password),
    hasLowercase: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
  };
}

export function validatePasswordResetInput(
  newPassword: string,
  confirmPassword: string
): { valid: boolean; message?: string } {
  if (!newPassword) {
    return { valid: false, message: 'New password is required.' };
  }
  if (newPassword.length > 128) {
    return { valid: false, message: 'New password must not exceed 128 characters.' };
  }
  const checks = getPasswordStrengthChecks(newPassword);
  if (!checks.minLength) {
    return { valid: false, message: 'Password must be at least 8 characters long.' };
  }
  if (!checks.hasUppercase) {
    return { valid: false, message: 'Password must include at least one uppercase letter.' };
  }
  if (!checks.hasLowercase) {
    return { valid: false, message: 'Password must include at least one lowercase letter.' };
  }
  if (!checks.hasNumber) {
    return { valid: false, message: 'Password must include at least one number.' };
  }
  if (newPassword !== confirmPassword) {
    return { valid: false, message: 'New password and confirm password do not match.' };
  }
  return { valid: true };
}

