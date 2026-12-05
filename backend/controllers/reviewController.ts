import type { Response } from 'express';
import { Review } from '../models/Review';
import { Booking } from '../models/Booking';
import { Vendor } from '../models/Vendor';
import { notifyReviewReceived } from '../services/emailService';
import type { AuthenticatedRequest } from '../middleware/authMiddleware';

export async function createReview(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user?.residentId) {
    res.status(403).json({ success: false, message: 'Only residents can submit reviews.' });
    return;
  }

  const bookingId = String(req.body.bookingId || '').trim();
  const rating = Number(req.body.rating);
  const comment = String(req.body.comment || '').trim();

  const booking = await Booking.findById(bookingId);
  if (!booking) {
    res.status(404).json({ success: false, message: 'Booking not found.' });
    return;
  }

  if (String(booking.residentId) !== req.user.residentId) {
    res.status(403).json({ success: false, message: 'You can only review your own bookings.' });
    return;
  }

  if (booking.status !== 'Completed') {
    res.status(400).json({
      success: false,
      message: 'Reviews can only be submitted after a booking is marked Completed.',
    });
    return;
  }

  const existing = await Review.findOne({ bookingId: booking._id });
  if (existing || booking.hasReview) {
    res.status(409).json({
      success: false,
      message: 'A review has already been submitted for this booking.',
    });
    return;
  }

  const review = await Review.create({
    societyId: req.user.societyId,
    bookingId: booking._id,
    residentId: booking.residentId,
    vendorId: booking.vendorId,
    rating,
    comment,
  });

  booking.hasReview = true;
  await booking.save();

  // Recompute Vendor averageRating & totalReviews deterministically
  const stats = await Review.aggregate([
    { $match: { vendorId: booking.vendorId } },
    { $group: { _id: '$vendorId', avgRating: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);

  if (stats[0]) {
    await Vendor.findByIdAndUpdate(booking.vendorId, {
      averageRating: Number(stats[0].avgRating.toFixed(2)),
      totalReviews: stats[0].count,
    });
  }

  const populated = await Review.findById(review._id)
    .populate('residentId', 'fullName block unitNumber')
    .populate('vendorId', 'businessName contactEmail averageRating totalReviews')
    .lean();

  const popVendor = populated?.vendorId as unknown as {
    businessName?: string;
    contactEmail?: string;
    averageRating?: number;
    totalReviews?: number;
  } | undefined;
  const popRes = populated?.residentId as unknown as { fullName?: string } | undefined;

  if (popVendor?.contactEmail) {
    void notifyReviewReceived({
      societyId: req.user.societyId,
      vendorEmail: popVendor.contactEmail,
      vendorName: popVendor.businessName || 'Service Provider',
      residentName: popRes?.fullName || req.user.fullName,
      rating,
      comment,
      averageRating: popVendor.averageRating ?? rating,
      totalReviews: popVendor.totalReviews ?? 1,
    }).catch((err) => console.warn('Review notification email error:', err));
  }

  res.status(201).json({ success: true, data: populated });
}

export async function getVendorReviews(req: AuthenticatedRequest, res: Response): Promise<void> {
  const vendorId = req.params.vendorId || req.user?.vendorId;
  if (!vendorId) {
    res.status(400).json({ success: false, message: 'Vendor ID is required.' });
    return;
  }

  const reviews = await Review.find({ vendorId })
    .populate('residentId', 'fullName block unitNumber')
    .populate('bookingId', 'scheduledDate problemDescription')
    .sort({ createdAt: -1 })
    .lean();

  res.json({ success: true, data: reviews });
}

export async function getAllReviews(req: AuthenticatedRequest, res: Response): Promise<void> {
  const reviews = await Review.find({ societyId: req.user!.societyId })
    .populate('residentId', 'fullName block unitNumber')
    .populate('vendorId', 'businessName')
    .sort({ createdAt: -1 })
    .lean();

  res.json({ success: true, data: reviews });
}
