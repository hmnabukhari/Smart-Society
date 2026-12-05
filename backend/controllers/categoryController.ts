import type { Response } from 'express';
import { ServiceCategory } from '../models/ServiceCategory';
import type { AuthenticatedRequest } from '../middleware/authMiddleware';

export async function getCategories(req: AuthenticatedRequest, res: Response): Promise<void> {
  const categories = await ServiceCategory.find({ societyId: req.user!.societyId })
    .sort({ name: 1 })
    .lean();
  res.json({ success: true, data: categories });
}

export async function createCategory(req: AuthenticatedRequest, res: Response): Promise<void> {
  const name = String(req.body.name || '').trim();
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const description = String(req.body.description || '').trim();
  const icon = String(req.body.icon || 'Wrench').trim();

  const existing = await ServiceCategory.findOne({ societyId: req.user!.societyId, slug });
  if (existing) {
    res.status(409).json({ success: false, message: 'Service category already exists.' });
    return;
  }

  const category = await ServiceCategory.create({
    societyId: req.user!.societyId,
    name,
    slug,
    description,
    icon,
  });
  res.status(201).json({ success: true, data: category });
}

export async function updateCategory(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { id } = req.params;
  const name = String(req.body.name || '').trim();
  const update: Record<string, unknown> = {
    description: req.body.description,
    icon: req.body.icon,
    isActive: req.body.isActive,
  };
  if (name) {
    update.name = name;
    update.slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  const category = await ServiceCategory.findByIdAndUpdate(id, update, {
    new: true,
    runValidators: true,
  });
  if (!category) {
    res.status(404).json({ success: false, message: 'Category not found.' });
    return;
  }
  res.json({ success: true, data: category });
}

export async function deleteCategory(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { id } = req.params;
  const deleted = await ServiceCategory.findByIdAndDelete(id);
  if (!deleted) {
    res.status(404).json({ success: false, message: 'Category not found.' });
    return;
  }
  res.json({ success: true, message: 'Category deleted.' });
}
