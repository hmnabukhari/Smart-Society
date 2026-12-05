import mongoose from 'mongoose';
import type { Response } from 'express';
import { Resident } from '../models/Resident';
import { Vendor } from '../models/Vendor';
import { Booking } from '../models/Booking';
import { Complaint } from '../models/Complaint';
import { Review } from '../models/Review';
import { ServiceCategory } from '../models/ServiceCategory';
import type { AuthenticatedRequest } from '../middleware/authMiddleware';

export async function getResidentAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
  const residentId = new mongoose.Types.ObjectId(req.user!.residentId);
  const societyId = new mongoose.Types.ObjectId(req.user!.societyId);

  const [
    totalBookings,
    pendingBookings,
    completedBookings,
    activeComplaints,
    recentBookings,
    recentComplaints,
    recommendedVendors,
  ] = await Promise.all([
    Booking.countDocuments({ residentId }),
    Booking.countDocuments({ residentId, status: { $in: ['Pending', 'Accepted', 'In Progress'] } }),
    Booking.countDocuments({ residentId, status: 'Completed' }),
    Complaint.countDocuments({
      residentId,
      status: { $in: ['Submitted', 'Under Review', 'Assigned', 'In Progress'] },
    }),
    Booking.find({ residentId })
      .populate('vendorId', 'businessName')
      .populate('categoryId', 'name')
      .sort({ createdAt: -1 })
      .limit(4)
      .lean(),
    Complaint.find({ residentId }).sort({ createdAt: -1 }).limit(4).lean(),
    Vendor.find({ societyId, isActive: true, 'availability.isAvailable': true })
      .populate('categoryId', 'name')
      .sort({ averageRating: -1, completedJobs: -1 })
      .limit(4)
      .lean(),
  ]);

  res.json({
    success: true,
    data: {
      kpis: {
        totalBookings,
        pendingBookings,
        completedBookings,
        activeComplaints,
      },
      recentBookings,
      recentComplaints,
      recommendedVendors,
    },
  });
}

export async function getVendorAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
  const vendorId = new mongoose.Types.ObjectId(req.user!.vendorId);

  const [vendor, incomingRequests, acceptedJobs, completedJobs, rejectedRequests, recentReviews] =
    await Promise.all([
      Vendor.findById(vendorId).populate('categoryId', 'name').lean(),
      Booking.countDocuments({ vendorId, status: 'Pending' }),
      Booking.countDocuments({ vendorId, status: { $in: ['Accepted', 'In Progress'] } }),
      Booking.countDocuments({ vendorId, status: 'Completed' }),
      Booking.countDocuments({ vendorId, status: 'Rejected' }),
      Review.find({ vendorId })
        .populate('residentId', 'fullName block unitNumber')
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
    ]);

  res.json({
    success: true,
    data: {
      kpis: {
        incomingRequests,
        acceptedJobs,
        completedJobs,
        rejectedRequests,
        averageRating: vendor?.averageRating || 0,
        totalReviews: vendor?.totalReviews || 0,
      },
      vendor,
      recentReviews,
    },
  });
}

export async function getAdminAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
  const societyId = new mongoose.Types.ObjectId(req.user!.societyId);

  const [
    totalResidents,
    totalVendors,
    totalBookings,
    totalComplaints,
    pendingComplaints,
    resolvedComplaints,
    criticalComplaints,
    topCategoriesRaw,
    complaintByCategory,
    complaintByStatus,
    vendorPerformance,
    monthlyBookingsRaw,
    monthlyComplaintsRaw,
  ] = await Promise.all([
    Resident.countDocuments({ societyId }),
    Vendor.countDocuments({ societyId, isActive: true }),
    Booking.countDocuments({ societyId }),
    Complaint.countDocuments({ societyId }),
    Complaint.countDocuments({
      societyId,
      status: { $in: ['Submitted', 'Under Review', 'Assigned', 'In Progress'] },
    }),
    Complaint.countDocuments({ societyId, status: { $in: ['Resolved', 'Closed'] } }),
    Complaint.countDocuments({ societyId, priority: 'Critical', status: { $nin: ['Resolved', 'Closed'] } }),
    Booking.aggregate([
      { $match: { societyId } },
      { $group: { _id: '$categoryId', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 6 },
    ]),
    Complaint.aggregate([
      { $match: { societyId } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Complaint.aggregate([
      { $match: { societyId } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Vendor.find({ societyId, isActive: true })
      .populate('categoryId', 'name')
      .sort({ completedJobs: -1, averageRating: -1 })
      .limit(6)
      .select('businessName completedJobs averageRating totalReviews categoryId')
      .lean(),
    Booking.aggregate([
      { $match: { societyId } },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
          },
          bookings: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]),
    Complaint.aggregate([
      { $match: { societyId } },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
          },
          complaints: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]),
  ]);

  const categories = await ServiceCategory.find({ societyId }).lean();
  const catMap = new Map(categories.map((c) => [String(c._id), c.name]));

  const requestedCategories = topCategoriesRaw.map((item) => ({
    name: catMap.get(String(item._id)) || 'General',
    bookings: item.count,
  }));

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlyMap = new Map<string, { month: string; bookings: number; complaints: number }>();

  for (const b of monthlyBookingsRaw) {
    const key = `${b._id.year}-${b._id.month}`;
    const label = `${monthNames[b._id.month - 1]} ${b._id.year}`;
    monthlyMap.set(key, { month: label, bookings: b.bookings, complaints: 0 });
  }
  for (const c of monthlyComplaintsRaw) {
    const key = `${c._id.year}-${c._id.month}`;
    const label = `${monthNames[c._id.month - 1]} ${c._id.year}`;
    const existing = monthlyMap.get(key) || { month: label, bookings: 0, complaints: 0 };
    existing.complaints = c.complaints;
    monthlyMap.set(key, existing);
  }

  const monthlyTrends = Array.from(monthlyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, v]) => v);

  res.json({
    success: true,
    data: {
      kpis: {
        totalResidents,
        totalVendors,
        totalBookings,
        totalComplaints,
        pendingComplaints,
        resolvedComplaints,
        criticalComplaints,
      },
      requestedCategories,
      complaintDistribution: complaintByCategory.map((c) => ({ name: c._id, count: c.count })),
      complaintStatuses: complaintByStatus.map((s) => ({ name: s._id, count: s.count })),
      vendorPerformance: vendorPerformance.map((v) => ({
        name: v.businessName,
        completedJobs: v.completedJobs,
        averageRating: v.averageRating,
      })),
      monthlyTrends,
    },
  });
}
