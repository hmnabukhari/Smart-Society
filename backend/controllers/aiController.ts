import mongoose from 'mongoose';
import type { Response } from 'express';
import { ServiceCategory } from '../models/ServiceCategory';
import { Department } from '../models/Department';
import { Vendor } from '../models/Vendor';
import { Complaint } from '../models/Complaint';
import {
  classifyServiceDescription,
  generateComplaintSummary,
  runSafeManagementQuery,
  triageComplaintWithAI,
} from '../services/aiService';
import { rankVendors, type CandidateVendor } from '../services/recommendationService';
import type { AuthenticatedRequest } from '../middleware/authMiddleware';

export async function aiClassifyService(req: AuthenticatedRequest, res: Response): Promise<void> {
  const description = String(req.body.description || '').trim();
  const categories = await ServiceCategory.find({ societyId: req.user!.societyId, isActive: true }).lean();
  const categoryNames = categories.map((c) => c.name);

  const classification = await classifyServiceDescription(description, categoryNames);
  const matchedCat = categories.find(
    (c) => c.name.toLowerCase() === classification.category.toLowerCase()
  );

  res.json({
    success: true,
    data: {
      ...classification,
      categoryId: matchedCat ? String(matchedCat._id) : undefined,
    },
  });
}

export async function aiTriageComplaint(req: AuthenticatedRequest, res: Response): Promise<void> {
  const title = String(req.body.title || '').trim();
  const description = String(req.body.description || '').trim();

  const departments = await Department.find({ societyId: req.user!.societyId, isActive: true }).lean();
  const deptNames = departments.map((d) => d.name);

  const triage = await triageComplaintWithAI(title, description, deptNames);
  res.json({ success: true, data: triage });
}

export async function aiRecommendVendors(req: AuthenticatedRequest, res: Response): Promise<void> {
  const categoryId = req.body.categoryId ? String(req.body.categoryId).trim() : '';
  const categoryName = req.body.categoryName ? String(req.body.categoryName).trim() : '';

  let resolvedCategoryId = categoryId;
  if (!resolvedCategoryId && categoryName) {
    const cat = await ServiceCategory.findOne({
      societyId: req.user!.societyId,
      name: { $regex: `^${categoryName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    }).lean();
    if (cat) resolvedCategoryId = String(cat._id);
  }

  const filter: Record<string, unknown> = { societyId: req.user!.societyId, isActive: true };
  if (resolvedCategoryId && mongoose.Types.ObjectId.isValid(resolvedCategoryId)) {
    filter.categoryId = resolvedCategoryId;
  }

  const vendors = await Vendor.find(filter).populate('categoryId', 'name').lean();
  const candidates: CandidateVendor[] = vendors.map((v) => {
    const cat = v.categoryId as unknown as { _id: unknown; name: string } | null;
    return {
      _id: String(v._id),
      businessName: v.businessName,
      description: v.description,
      categoryId: cat?._id ? String(cat._id) : '',
      categoryName: cat?.name || 'Service',
      contactPhone: v.contactPhone,
      contactEmail: v.contactEmail,
      basePrice: v.basePrice,
      priceUnit: v.priceUnit,
      availability: v.availability,
      averageRating: v.averageRating,
      totalReviews: v.totalReviews,
      completedJobs: v.completedJobs,
      isActive: v.isActive,
    };
  });

  const ranked = rankVendors(candidates, resolvedCategoryId || undefined);
  res.json({ success: true, data: ranked });
}

export async function aiComplaintSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
  const societyId = new mongoose.Types.ObjectId(req.user!.societyId);

  const [totalComplaints, byCategory, byBlock, byPriority, recent] = await Promise.all([
    Complaint.countDocuments({ societyId }),
    Complaint.aggregate([
      { $match: { societyId } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Complaint.aggregate([
      { $match: { societyId } },
      { $group: { _id: '$locationBlock', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Complaint.aggregate([
      { $match: { societyId } },
      { $group: { _id: '$priority', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Complaint.find({ societyId }).sort({ createdAt: -1 }).limit(8).select('title').lean(),
  ]);

  const result = await generateComplaintSummary({
    totalComplaints,
    byCategory: byCategory.map((c) => ({ category: c._id, count: c.count })),
    byBlock: byBlock.map((b) => ({ block: b._id, count: b.count })),
    byPriority: byPriority.map((p) => ({ priority: p._id, count: p.count })),
    recentTitles: recent.map((r) => r.title),
  });

  res.json({ success: true, data: result });
}

export async function aiManagementQuery(req: AuthenticatedRequest, res: Response): Promise<void> {
  const question = String(req.body.question || '').trim();
  const result = await runSafeManagementQuery(question, req.user!.societyId);
  res.json({ success: true, data: result });
}
