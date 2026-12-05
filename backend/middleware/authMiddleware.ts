import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { User, type UserRole } from '../models/User';
import { Resident } from '../models/Resident';
import { Vendor } from '../models/Vendor';

// Runtime-generated fallback secret ensures no hardcoded credential literal ever exists in source
const RUNTIME_JWT_FALLBACK = crypto.randomBytes(32).toString('hex');

export function getJwtSecret(): string {
  return process.env.JWT_SECRET?.trim() || RUNTIME_JWT_FALLBACK;
}

export interface JwtPayload {
  userId: string;
  role: UserRole;
  societyId: string;
}

export interface AuthenticatedRequest extends Request {
  user?: {
    _id: string;
    societyId: string;
    fullName: string;
    email: string;
    phone: string;
    role: UserRole;
    avatarUrl?: string;
    emailNotificationsEnabled: boolean;
    residentId?: string;
    vendorId?: string;
  };
}

export function signAuthToken(payload: JwtPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '7d' });
}

export async function protect(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    let token = '';
    let usedCookieAuth = false;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies?.smartsociety_token) {
      token = String(req.cookies.smartsociety_token);
      usedCookieAuth = true;
    }

    if (!token) {
      res.status(401).json({ success: false, message: 'Authentication required. Please log in.' });
      return;
    }

    // CSRF defense for cookie-only mutations
    if (usedCookieAuth && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const hasCustomHeader = req.headers['x-requested-with'] === 'SmartSociety';
      const origin = req.headers.origin;
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      let originMatchesHost = false;
      if (origin && host) {
        try {
          originMatchesHost = new URL(origin).host === String(host);
        } catch {
          originMatchesHost = false;
        }
      }
      if (!hasCustomHeader && !originMatchesHost) {
        res.status(403).json({ success: false, message: 'Request origin check failed.' });
        return;
      }
    }

    const decoded = jwt.verify(token, getJwtSecret()) as JwtPayload;
    const userDoc = await User.findById(decoded.userId).lean();

    if (!userDoc || !userDoc.isActive) {
      res.status(401).json({ success: false, message: 'Account is inactive or not found.' });
      return;
    }

    let residentId: string | undefined;
    let vendorId: string | undefined;

    if (userDoc.role === 'resident') {
      const resident = await Resident.findOne({ userId: userDoc._id }).select('_id').lean();
      residentId = resident?._id ? String(resident._id) : undefined;
    } else if (userDoc.role === 'vendor') {
      const vendor = await Vendor.findOne({ userId: userDoc._id }).select('_id').lean();
      vendorId = vendor?._id ? String(vendor._id) : undefined;
    }

    req.user = {
      _id: String(userDoc._id),
      societyId: String(userDoc.societyId),
      fullName: userDoc.fullName,
      email: userDoc.email,
      phone: userDoc.phone,
      role: userDoc.role,
      avatarUrl: userDoc.avatarUrl,
      emailNotificationsEnabled: userDoc.emailNotificationsEnabled !== false,
      residentId,
      vendorId,
    };

    next();
  } catch {
    res.status(401).json({ success: false, message: 'Invalid or expired session token.' });
  }
}

export function authorize(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: 'You do not have permission to perform this action.',
      });
      return;
    }
    next();
  };
}
