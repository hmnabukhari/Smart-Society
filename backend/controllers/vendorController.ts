import bcrypt from 'bcryptjs';
import type { Response } from 'express';
import { Vendor } from '../models/Vendor';
import { User } from '../models/User';
import { Review } from '../models/Review';
import { ServiceCategory } from '../models/ServiceCategory';
import {
  notifyVendorAccountStatus,
  notifyVendorOnboarded,
} from '../services/emailService';
import type { AuthenticatedRequest } from '../middleware/authMiddleware';

export async function getVendors(req: AuthenticatedRequest, res: Response): Promise<void> {
  const search = String(req.query.search || '').trim();
  const categoryId = String(req.query.categoryId || '').trim();
  const minRating = Number(req.query.minRating || 0);
  const maxPrice = Number(req.query.maxPrice || 0);
  const availableOnly = req.query.available === 'true';
  const includeInactive = req.user?.role === 'admin' && req.query.includeInactive === 'true';

  const filter: Record<string, unknown> = { societyId: req.user!.societyId };
  if (!includeInactive) {
    filter.isActive = true;
  }
  if (categoryId) {
    filter.categoryId = categoryId;
  }
  if (minRating > 0) {
    filter.averageRating = { $gte: minRating };
  }
  if (maxPrice > 0) {
    filter.basePrice = { $lte: maxPrice };
  }
  if (availableOnly) {
    filter['availability.isAvailable'] = true;
  }
  if (search) {
    filter.$or = [
      { businessName: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ];
  }

  const vendors = await Vendor.find(filter)
    .populate('categoryId', 'name slug icon')
    .populate('userId', 'emailNotificationsEnabled')
    .sort({ averageRating: -1, completedJobs: -1 })
    .lean();

  const data = vendors.map((v) => {
    const userObj = v.userId as unknown as { _id?: unknown; emailNotificationsEnabled?: boolean } | null;
    return {
      ...v,
      emailNotificationsEnabled: userObj?.emailNotificationsEnabled !== false,
    };
  });

  res.json({ success: true, data });
}

export async function getVendorById(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { id } = req.params;
  const vendor = await Vendor.findById(id).populate('categoryId', 'name slug icon').lean();
  if (!vendor) {
    res.status(404).json({ success: false, message: 'Vendor not found.' });
    return;
  }

  const reviews = await Review.find({ vendorId: id })
    .populate('residentId', 'fullName block unitNumber')
    .sort({ createdAt: -1 })
    .lean();

  res.json({ success: true, data: { ...vendor, reviews } });
}

export async function createVendor(req: AuthenticatedRequest, res: Response): Promise<void> {
  const businessName = String(req.body.businessName || '').trim();
  const email = String(req.body.contactEmail || '').trim().toLowerCase();
  const phone = String(req.body.contactPhone || '').trim();
  const categoryId = String(req.body.categoryId || '').trim();
  const description = String(req.body.description || '').trim();
  const basePrice = Number(req.body.basePrice || 0);
  const priceUnit = String(req.body.priceUnit || 'PKR / visit').trim();
  const password = String(req.body.password || 'SmartSociety@2026');

  const existing = await User.findOne({ email });
  if (existing) {
    res.status(409).json({ success: false, message: 'A user with this email already exists.' });
    return;
  }

  const category = await ServiceCategory.findById(categoryId);
  if (!category) {
    res.status(400).json({ success: false, message: 'Invalid service category.' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    societyId: req.user!.societyId,
    fullName: businessName,
    email,
    passwordHash,
    phone,
    role: 'vendor',
  });

  const vendor = await Vendor.create({
    societyId: req.user!.societyId,
    userId: user._id,
    categoryId: category._id,
    businessName,
    description,
    contactPhone: phone,
    contactEmail: email,
    basePrice,
    priceUnit,
    availability: req.body.availability || {
      isAvailable: true,
      days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      startHour: '09:00',
      endHour: '18:00',
    },
  });

  const populated = await Vendor.findById(vendor._id).populate('categoryId', 'name slug icon').lean();

  void notifyVendorOnboarded({
    societyId: req.user!.societyId,
    email: vendor.contactEmail,
    businessName: vendor.businessName,
    categoryName: category.name,
    temporaryPassword: password,
  }).catch((err) => console.warn('Vendor onboarding email error:', err));

  res.status(201).json({ success: true, data: populated });
}

export async function updateVendor(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { id } = req.params;
  const vendor = await Vendor.findById(id);
  if (!vendor) {
    res.status(404).json({ success: false, message: 'Vendor not found.' });
    return;
  }

  const previousActive = vendor.isActive;
  vendor.businessName = String(req.body.businessName || vendor.businessName).trim();
  vendor.description = String(req.body.description || vendor.description).trim();
  vendor.contactPhone = String(req.body.contactPhone || vendor.contactPhone).trim();
  vendor.basePrice = req.body.basePrice !== undefined ? Number(req.body.basePrice) : vendor.basePrice;
  vendor.priceUnit = String(req.body.priceUnit || vendor.priceUnit).trim();
  if (req.body.categoryId) {
    vendor.categoryId = req.body.categoryId;
  }
  const userUpdate: Record<string, unknown> = {};
  if (typeof req.body.isActive === 'boolean') {
    vendor.isActive = req.body.isActive;
    userUpdate.isActive = req.body.isActive;
  }
  if (typeof req.body.emailNotificationsEnabled === 'boolean') {
    userUpdate.emailNotificationsEnabled = req.body.emailNotificationsEnabled;
  }
  if (Object.keys(userUpdate).length > 0) {
    await User.findByIdAndUpdate(vendor.userId, userUpdate);
  }
  await vendor.save();

  if (typeof req.body.isActive === 'boolean' && previousActive !== vendor.isActive) {
    void notifyVendorAccountStatus({
      societyId: String(vendor.societyId),
      email: vendor.contactEmail,
      businessName: vendor.businessName,
      isActive: vendor.isActive,
    }).catch((err) => console.warn('Vendor status email error:', err));
  }

  const populated = await Vendor.findById(vendor._id)
    .populate('categoryId', 'name slug icon')
    .populate('userId', 'emailNotificationsEnabled')
    .lean();
  res.json({ success: true, data: populated });
}

export async function toggleVendorStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { id } = req.params;
  const vendor = await Vendor.findById(id);
  if (!vendor) {
    res.status(404).json({ success: false, message: 'Vendor not found.' });
    return;
  }

  vendor.isActive = !vendor.isActive;
  await vendor.save();
  await User.findByIdAndUpdate(vendor.userId, { isActive: vendor.isActive });

  void notifyVendorAccountStatus({
    societyId: String(vendor.societyId),
    email: vendor.contactEmail,
    businessName: vendor.businessName,
    isActive: vendor.isActive,
  }).catch((err) => console.warn('Vendor toggle email error:', err));

  res.json({ success: true, data: vendor });
}

export async function getMyVendorProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user?.vendorId) {
    res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    return;
  }

  const vendor = await Vendor.findById(req.user.vendorId)
    .populate('categoryId', 'name slug icon')
    .lean();
  res.json({ success: true, data: vendor });
}

export async function updateMyVendorProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user?.vendorId) {
    res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    return;
  }

  const vendor = await Vendor.findById(req.user.vendorId);
  if (!vendor) {
    res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    return;
  }

  vendor.businessName = String(req.body.businessName || vendor.businessName).trim();
  vendor.description = String(req.body.description || vendor.description).trim();
  vendor.contactPhone = String(req.body.contactPhone || vendor.contactPhone).trim();
  if (req.body.basePrice !== undefined) {
    vendor.basePrice = Math.max(0, Number(req.body.basePrice));
  }
  if (req.body.priceUnit) {
    vendor.priceUnit = String(req.body.priceUnit).trim();
  }
  await vendor.save();

  await User.findByIdAndUpdate(req.user._id, {
    fullName: vendor.businessName,
    phone: vendor.contactPhone,
  });

  const populated = await Vendor.findById(vendor._id).populate('categoryId', 'name slug icon').lean();
  res.json({ success: true, data: populated });
}

export async function updateMyAvailability(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user?.vendorId) {
    res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    return;
  }

  const vendor = await Vendor.findById(req.user.vendorId);
  if (!vendor) {
    res.status(404).json({ success: false, message: 'Vendor not found.' });
    return;
  }

  vendor.availability = {
    isAvailable:
      typeof req.body.isAvailable === 'boolean'
        ? req.body.isAvailable
        : vendor.availability.isAvailable,
    days: Array.isArray(req.body.days) ? req.body.days.map(String) : vendor.availability.days,
    startHour: String(req.body.startHour || vendor.availability.startHour),
    endHour: String(req.body.endHour || vendor.availability.endHour),
  };

  await vendor.save();
  res.json({ success: true, data: vendor });
}
