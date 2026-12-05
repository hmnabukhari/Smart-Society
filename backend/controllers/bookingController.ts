import type { Response } from 'express';
import { Booking, type BookingStatus } from '../models/Booking';
import { Vendor } from '../models/Vendor';
import { canTransitionBookingStatus, isDayAvailable } from '../utils/validationRules';
import {
  notifyBookingCreated,
  notifyBookingStatusChanged,
} from '../services/emailService';
import type { AuthenticatedRequest } from '../middleware/authMiddleware';

export async function createBooking(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user?.residentId) {
    res.status(403).json({ success: false, message: 'Only residents can submit service bookings.' });
    return;
  }

  const vendorId = String(req.body.vendorId || '').trim();
  const problemDescription = String(req.body.problemDescription || '').trim();
  const aiDetectedCategory = String(req.body.aiDetectedCategory || '').trim();
  const scheduledDate = String(req.body.scheduledDate || '').trim();
  const timeSlot = String(req.body.timeSlot || '').trim();

  const vendor = await Vendor.findById(vendorId);
  if (!vendor || !vendor.isActive) {
    res.status(404).json({ success: false, message: 'Selected service provider is not active.' });
    return;
  }

  if (!vendor.availability.isAvailable) {
    res.status(400).json({
      success: false,
      message: `${vendor.businessName} is currently marked unavailable for new bookings.`,
    });
    return;
  }

  if (!isDayAvailable(scheduledDate, vendor.availability.days)) {
    res.status(400).json({
      success: false,
      message: `${vendor.businessName} does not operate on that day (${vendor.availability.days.join(', ')}).`,
    });
    return;
  }

  const conflict = await Booking.findOne({
    vendorId: vendor._id,
    scheduledDate,
    timeSlot,
    status: { $in: ['Pending', 'Accepted', 'In Progress'] },
  });

  if (conflict) {
    res.status(409).json({
      success: false,
      message: 'This vendor already has an active booking in the selected date and time slot.',
    });
    return;
  }

  const booking = await Booking.create({
    societyId: req.user.societyId,
    residentId: req.user.residentId,
    vendorId: vendor._id,
    categoryId: vendor.categoryId,
    problemDescription,
    aiDetectedCategory,
    scheduledDate,
    timeSlot,
    estimatedPrice: vendor.basePrice,
    status: 'Pending',
  });

  const populated = await Booking.findById(booking._id)
    .populate('vendorId', 'businessName contactPhone contactEmail priceUnit basePrice averageRating')
    .populate('categoryId', 'name')
    .populate('residentId', 'fullName block unitNumber phone email')
    .lean();

  const popVendor = populated?.vendorId as unknown as { businessName?: string; contactEmail?: string } | undefined;
  const popCat = populated?.categoryId as unknown as { name?: string } | undefined;
  const popRes = populated?.residentId as unknown as {
    fullName?: string;
    block?: string;
    unitNumber?: string;
    email?: string;
  } | undefined;

  void notifyBookingCreated({
    societyId: req.user.societyId,
    residentEmail: popRes?.email || req.user.email,
    residentName: popRes?.fullName || req.user.fullName,
    residentBlock: popRes?.block || '',
    residentUnit: popRes?.unitNumber || '',
    vendorEmail: popVendor?.contactEmail || vendor.contactEmail,
    vendorName: popVendor?.businessName || vendor.businessName,
    categoryName: popCat?.name || aiDetectedCategory || 'Home Service',
    scheduledDate,
    timeSlot,
    problemDescription,
    estimatedPrice: vendor.basePrice,
  }).catch((err) => console.warn('Booking created email error:', err));

  res.status(201).json({ success: true, data: populated });
}

export async function getBookings(req: AuthenticatedRequest, res: Response): Promise<void> {
  const status = String(req.query.status || '').trim();
  const filter: Record<string, unknown> = { societyId: req.user!.societyId };

  if (req.user!.role === 'resident') {
    filter.residentId = req.user!.residentId;
  } else if (req.user!.role === 'vendor') {
    filter.vendorId = req.user!.vendorId;
  }

  if (status) {
    filter.status = status;
  }

  const bookings = await Booking.find(filter)
    .populate('residentId', 'fullName block unitNumber phone email')
    .populate('vendorId', 'businessName contactPhone basePrice priceUnit averageRating')
    .populate('categoryId', 'name')
    .sort({ createdAt: -1 })
    .lean();

  res.json({ success: true, data: bookings });
}

export async function updateBookingStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { id } = req.params;
  const nextStatus = String(req.body.status || '').trim() as BookingStatus;
  const vendorNotes = req.body.vendorNotes ? String(req.body.vendorNotes).trim() : undefined;
  const cancellationReason = req.body.cancellationReason
    ? String(req.body.cancellationReason).trim()
    : undefined;

  const booking = await Booking.findById(id);
  if (!booking) {
    res.status(404).json({ success: false, message: 'Booking not found.' });
    return;
  }

  // Ownership check
  if (req.user!.role === 'resident' && String(booking.residentId) !== req.user!.residentId) {
    res.status(403).json({ success: false, message: 'You can only update your own bookings.' });
    return;
  }
  if (req.user!.role === 'vendor' && String(booking.vendorId) !== req.user!.vendorId) {
    res.status(403).json({ success: false, message: 'You can only manage bookings assigned to you.' });
    return;
  }

  if (!canTransitionBookingStatus(booking.status, nextStatus, req.user!.role)) {
    res.status(400).json({
      success: false,
      message: `Cannot change booking status from "${booking.status}" to "${nextStatus}" as ${req.user!.role}.`,
    });
    return;
  }

  const previousStatus = booking.status;
  booking.status = nextStatus;
  if (vendorNotes !== undefined) booking.vendorNotes = vendorNotes;
  if (cancellationReason !== undefined) booking.cancellationReason = cancellationReason;
  await booking.save();

  if (previousStatus !== 'Completed' && nextStatus === 'Completed') {
    await Vendor.findByIdAndUpdate(booking.vendorId, { $inc: { completedJobs: 1 } });
  }

  const populated = await Booking.findById(booking._id)
    .populate('residentId', 'fullName block unitNumber phone email')
    .populate('vendorId', 'businessName contactPhone contactEmail basePrice priceUnit averageRating')
    .populate('categoryId', 'name')
    .lean();

  const popRes = populated?.residentId as unknown as { fullName?: string; email?: string } | undefined;
  const popVendor = populated?.vendorId as unknown as {
    businessName?: string;
    contactEmail?: string;
    contactPhone?: string;
  } | undefined;

  if (popRes?.email && popVendor?.contactEmail) {
    void notifyBookingStatusChanged({
      societyId: String(booking.societyId),
      previousStatus,
      nextStatus,
      actorRole: req.user!.role,
      residentEmail: popRes.email,
      residentName: popRes.fullName || 'Resident',
      vendorEmail: popVendor.contactEmail,
      vendorName: popVendor.businessName || 'Service Provider',
      vendorPhone: popVendor.contactPhone,
      scheduledDate: booking.scheduledDate,
      timeSlot: booking.timeSlot,
      vendorNotes: booking.vendorNotes,
      cancellationReason: booking.cancellationReason,
    }).catch((err) => console.warn('Booking status email error:', err));
  }

  res.json({ success: true, data: populated });
}
