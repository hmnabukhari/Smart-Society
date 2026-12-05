import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Response } from 'express';
import { User } from '../models/User';
import { Resident } from '../models/Resident';
import { Vendor } from '../models/Vendor';
import { Unit } from '../models/Unit';
import { Society } from '../models/Society';
import {
  getJwtSecret,
  signAuthToken,
  type AuthenticatedRequest,
  type JwtPayload,
} from '../middleware/authMiddleware';
import { processImageUpload } from '../services/uploadService';
import { validatePasswordChangeInput } from '../utils/validationRules';
import {
  isBrevoConfigured,
  notifyPasswordChanged,
  notifyResidentWelcome,
} from '../services/emailService';

function setSessionCookie(res: Response, token: string): void {
  res.cookie('smartsociety_token', token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export async function registerResident(req: AuthenticatedRequest, res: Response): Promise<void> {
  const fullName = String(req.body.fullName || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const phone = String(req.body.phone || '').trim();
  const unitId = String(req.body.unitId || '').trim();

  const existing = await User.findOne({ email });
  if (existing) {
    res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    return;
  }

  const society = await Society.findOne({ isActive: true });
  if (!society) {
    res.status(500).json({ success: false, message: 'No active residential society configured.' });
    return;
  }

  const unit = await Unit.findById(unitId);
  if (!unit) {
    res.status(400).json({ success: false, message: 'Please select a valid residential unit.' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    societyId: society._id,
    fullName,
    email,
    passwordHash,
    phone,
    role: 'resident',
  });

  const resident = await Resident.create({
    societyId: society._id,
    userId: user._id,
    unitId: unit._id,
    fullName,
    email,
    phone,
    address: unit.address,
    block: unit.block,
    unitNumber: unit.unitNumber,
  });

  if (unit.occupancyStatus !== 'occupied') {
    unit.occupancyStatus = 'occupied';
    await unit.save();
  }

  const token = signAuthToken({
    userId: String(user._id),
    role: 'resident',
    societyId: String(society._id),
  });

  setSessionCookie(res, token);

  void notifyResidentWelcome({
    societyId: String(society._id),
    societyName: society.name,
    email: user.email,
    fullName: user.fullName,
    block: unit.block,
    unitNumber: unit.unitNumber,
  }).catch((err) => console.warn('Welcome email error:', err));

  res.status(201).json({
    success: true,
    token,
    user: {
      _id: String(user._id),
      societyId: String(society._id),
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      avatarUrl: user.avatarUrl || '',
      emailNotificationsEnabled: user.emailNotificationsEnabled !== false,
      residentId: String(resident._id),
    },
    resident,
    society,
  });
}

export async function login(req: AuthenticatedRequest, res: Response): Promise<void> {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !user.isActive) {
    res.status(401).json({ success: false, message: 'Invalid email or password.' });
    return;
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    res.status(401).json({ success: false, message: 'Invalid email or password.' });
    return;
  }

  const [resident, vendor, society] = await Promise.all([
    user.role === 'resident' ? Resident.findOne({ userId: user._id }).populate('unitId').lean() : null,
    user.role === 'vendor' ? Vendor.findOne({ userId: user._id }).populate('categoryId').lean() : null,
    Society.findById(user.societyId).lean(),
  ]);

  const token = signAuthToken({
    userId: String(user._id),
    role: user.role,
    societyId: String(user.societyId),
  });

  setSessionCookie(res, token);

  res.json({
    success: true,
    token,
    user: {
      _id: String(user._id),
      societyId: String(user.societyId),
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      avatarUrl: user.avatarUrl || '',
      emailNotificationsEnabled: user.emailNotificationsEnabled !== false,
      residentId: resident?._id ? String(resident._id) : undefined,
      vendorId: vendor?._id ? String(vendor._id) : undefined,
    },
    resident,
    vendor,
    society,
  });
}

export async function logout(_req: AuthenticatedRequest, res: Response): Promise<void> {
  res.clearCookie('smartsociety_token', {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
  res.json({ success: true, message: 'Logged out successfully.' });
}

export async function getSessionStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  const token = req.cookies?.smartsociety_token ? String(req.cookies.smartsociety_token) : '';
  if (!token) {
    res.json({ success: true, authenticated: false, user: null });
    return;
  }
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as JwtPayload;
    const userDoc = await User.findById(decoded.userId).lean();
    if (!userDoc || !userDoc.isActive) {
      res.json({ success: true, authenticated: false, user: null });
      return;
    }
    const [resident, vendor, society] = await Promise.all([
      userDoc.role === 'resident'
        ? Resident.findOne({ userId: userDoc._id }).populate('unitId').lean()
        : null,
      userDoc.role === 'vendor'
        ? Vendor.findOne({ userId: userDoc._id }).populate('categoryId').lean()
        : null,
      Society.findById(userDoc.societyId).lean(),
    ]);
    const refreshedToken = signAuthToken({
      userId: String(userDoc._id),
      role: userDoc.role,
      societyId: String(userDoc.societyId),
    });
    res.json({
      success: true,
      authenticated: true,
      token: refreshedToken,
      user: {
        _id: String(userDoc._id),
        societyId: String(userDoc.societyId),
        fullName: userDoc.fullName,
        email: userDoc.email,
        phone: userDoc.phone,
        role: userDoc.role,
        avatarUrl: userDoc.avatarUrl || '',
        emailNotificationsEnabled: userDoc.emailNotificationsEnabled !== false,
        residentId: resident?._id ? String(resident._id) : undefined,
        vendorId: vendor?._id ? String(vendor._id) : undefined,
      },
      resident,
      vendor,
      society,
    });
  } catch {
    res.json({ success: true, authenticated: false, user: null });
  }
}

export async function getMe(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Not authenticated.' });
    return;
  }

  const [resident, vendor, society] = await Promise.all([
    req.user.role === 'resident'
      ? Resident.findOne({ userId: req.user._id }).populate('unitId').lean()
      : null,
    req.user.role === 'vendor'
      ? Vendor.findOne({ userId: req.user._id }).populate('categoryId').lean()
      : null,
    Society.findById(req.user.societyId).lean(),
  ]);

  const token = signAuthToken({
    userId: req.user._id,
    role: req.user.role,
    societyId: req.user.societyId,
  });

  res.json({
    success: true,
    token,
    user: req.user,
    resident,
    vendor,
    society,
  });
}

export async function updateMyProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Authentication required.' });
    return;
  }

  const fullName = String(req.body.fullName || req.user.fullName).trim();
  const phone = String(req.body.phone || req.user.phone).trim();
  const avatarUrl =
    req.body.avatarUrl !== undefined
      ? await processImageUpload(String(req.body.avatarUrl), 'smartsociety/avatars')
      : req.user.avatarUrl || '';

  const updatedUser = await User.findByIdAndUpdate(
    req.user._id,
    { fullName, phone, avatarUrl },
    { new: true }
  ).lean();

  if (req.user.role === 'resident' && req.user.residentId) {
    await Resident.findByIdAndUpdate(req.user.residentId, {
      fullName,
      phone,
      profileImage: avatarUrl,
    });
  }

  if (req.user.role === 'vendor' && req.user.vendorId) {
    await Vendor.findByIdAndUpdate(req.user.vendorId, {
      contactPhone: phone,
      profilePicture: avatarUrl,
    });
  }

  const resident =
    req.user.role === 'resident'
      ? await Resident.findOne({ userId: req.user._id }).populate('unitId').lean()
      : null;

  res.json({
    success: true,
    user: {
      ...req.user,
      fullName: updatedUser?.fullName || fullName,
      phone: updatedUser?.phone || phone,
      avatarUrl: updatedUser?.avatarUrl || avatarUrl,
    },
    resident,
  });
}

export async function changeMyPassword(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Authentication required.' });
    return;
  }

  const currentPassword = String(req.body.currentPassword || '');
  const newPassword = String(req.body.newPassword || '');
  const confirmPassword =
    req.body.confirmPassword !== undefined ? String(req.body.confirmPassword) : undefined;

  const check = validatePasswordChangeInput(currentPassword, newPassword, confirmPassword);
  if (!check.valid) {
    res.status(400).json({ success: false, message: check.message });
    return;
  }

  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!user || !user.isActive) {
    res.status(401).json({ success: false, message: 'Account is inactive or not found.' });
    return;
  }

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    res.status(400).json({ success: false, message: 'Current password is incorrect.' });
    return;
  }

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();

  void notifyPasswordChanged({
    societyId: String(user.societyId),
    userId: String(user._id),
    email: user.email,
    fullName: user.fullName,
  }).catch((err) => console.warn('Password alert email error:', err));

  const token = signAuthToken({
    userId: String(user._id),
    role: user.role,
    societyId: String(user.societyId),
  });
  setSessionCookie(res, token);

  res.json({
    success: true,
    message: 'Password updated successfully.',
    token,
  });
}

export async function getNotificationSettings(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Authentication required.' });
    return;
  }
  const [userDoc, societyDoc] = await Promise.all([
    User.findById(req.user._id).select('emailNotificationsEnabled').lean(),
    Society.findById(req.user.societyId).select('emailNotificationsEnabled name').lean(),
  ]);

  res.json({
    success: true,
    data: {
      emailNotificationsEnabled: userDoc?.emailNotificationsEnabled !== false,
      societyEmailNotificationsEnabled: societyDoc?.emailNotificationsEnabled !== false,
      brevoConfigured: isBrevoConfigured(),
    },
  });
}

export async function updateMyNotificationPreference(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Authentication required.' });
    return;
  }

  const enabled = Boolean(req.body.emailNotificationsEnabled);
  const updated = await User.findByIdAndUpdate(
    req.user._id,
    { emailNotificationsEnabled: enabled },
    { new: true }
  ).lean();

  res.json({
    success: true,
    message: `Email notifications turned ${enabled ? 'ON' : 'OFF'}.`,
    data: {
      emailNotificationsEnabled: updated?.emailNotificationsEnabled !== false,
    },
  });
}

export async function updateSocietyNotificationPreference(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ success: false, message: 'Only society admins can manage society-wide settings.' });
    return;
  }

  const enabled = Boolean(req.body.emailNotificationsEnabled);
  const updated = await Society.findByIdAndUpdate(
    req.user.societyId,
    { emailNotificationsEnabled: enabled },
    { new: true }
  ).lean();

  res.json({
    success: true,
    message: `Society-wide email notifications turned ${enabled ? 'ON' : 'OFF'}.`,
    society: updated,
    data: {
      societyEmailNotificationsEnabled: updated?.emailNotificationsEnabled !== false,
    },
  });
}
