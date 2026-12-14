import axios from 'axios';

export type UserRole = 'resident' | 'vendor' | 'admin';

export interface AuthUser {
  _id: string;
  societyId: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  avatarUrl?: string;
  emailNotificationsEnabled?: boolean;
  residentId?: string;
  vendorId?: string;
}

export interface UnitItem {
  _id: string;
  block: string;
  unitNumber: string;
  floor: number;
  unitType: string;
  address: string;
  occupancyStatus: 'occupied' | 'vacant';
}

export interface ServiceCategoryItem {
  _id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  isActive: boolean;
}

export interface VendorItem {
  _id: string;
  businessName: string;
  description: string;
  categoryId: { _id: string; name: string; slug?: string; icon?: string } | string;
  contactPhone: string;
  contactEmail: string;
  profilePicture?: string;
  basePrice: number;
  priceUnit: string;
  availability: {
    isAvailable: boolean;
    days: string[];
    startHour: string;
    endHour: string;
  };
  averageRating: number;
  totalReviews: number;
  completedJobs: number;
  isActive: boolean;
  emailNotificationsEnabled?: boolean;
  recommendationScore?: number;
  matchReason?: string;
}

export interface BookingItem {
  _id: string;
  residentId: { _id: string; fullName: string; block: string; unitNumber: string; phone: string; email?: string };
  vendorId: { _id: string; businessName: string; contactPhone: string; basePrice: number; priceUnit: string; averageRating: number };
  categoryId: { _id: string; name: string };
  problemDescription: string;
  aiDetectedCategory?: string;
  scheduledDate: string;
  timeSlot: string;
  estimatedPrice: number;
  status: 'Pending' | 'Accepted' | 'Rejected' | 'In Progress' | 'Completed' | 'Cancelled';
  vendorNotes?: string;
  cancellationReason?: string;
  hasReview: boolean;
  createdAt: string;
}

export interface ComplaintItem {
  _id: string;
  residentId: { _id: string; fullName: string; block: string; unitNumber: string; phone?: string };
  departmentId?: { _id: string; name: string; code: string; headName: string } | null;
  title: string;
  description: string;
  category: string;
  locationBlock: string;
  unitNumber: string;
  evidenceUrl?: string;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  isEmergencyFlagged: boolean;
  aiTriage?: {
    suggestedCategory: string;
    suggestedPriority: string;
    suggestedDepartment: string;
    reason: string;
  };
  status: 'Submitted' | 'Under Review' | 'Assigned' | 'In Progress' | 'Resolved' | 'Closed';
  adminNotes?: string;
  resolvedAt?: string | null;
  createdAt: string;
}

// Keep JWT strictly in JS memory rather than localStorage/sessionStorage
let inMemoryToken = '';

export function setInMemoryToken(token: string): void {
  inMemoryToken = token;
}

export function getInMemoryToken(): string {
  return inMemoryToken;
}

const configuredApiOrigin = import.meta.env.VITE_API_URL
  ? String(import.meta.env.VITE_API_URL)
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/api$/i, '')
  : '';

export const api = axios.create({
  baseURL: configuredApiOrigin ? `${configuredApiOrigin}/api` : '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'SmartSociety',
  },
});

api.interceptors.request.use((config) => {
  if (inMemoryToken) {
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return config;
});

api.interceptors.response.use((response) => {
  if (typeof response.data === 'string' || response.data === null || typeof response.data !== 'object') {
    throw new Error(
      'Unable to reach the SmartSociety API (received an HTML or non-JSON response). In preview mode, ensure the backend server is running and VITE_API_URL is configured for your environment.'
    );
  }
  return response;
});

export function getApiErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    if (data?.message) return data.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
