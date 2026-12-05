import type { Response } from 'express';
import { Department } from '../models/Department';
import { Complaint } from '../models/Complaint';
import type { AuthenticatedRequest } from '../middleware/authMiddleware';

export async function getDepartments(req: AuthenticatedRequest, res: Response): Promise<void> {
  const departments = await Department.find({ societyId: req.user!.societyId })
    .sort({ name: 1 })
    .lean();

  const complaintCounts = await Complaint.aggregate([
    { $match: { departmentId: { $ne: null } } },
    { $group: { _id: '$departmentId', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(complaintCounts.map((c) => [String(c._id), c.count]));

  const data = departments.map((dept) => ({
    ...dept,
    assignedComplaints: countMap.get(String(dept._id)) || 0,
  }));

  res.json({ success: true, data });
}

export async function createDepartment(req: AuthenticatedRequest, res: Response): Promise<void> {
  const name = String(req.body.name || '').trim();
  const code = String(req.body.code || name.slice(0, 4)).trim().toUpperCase();
  const description = String(req.body.description || '').trim();
  const headName = String(req.body.headName || '').trim();
  const contactEmail = String(req.body.contactEmail || '').trim().toLowerCase();

  const existing = await Department.findOne({ societyId: req.user!.societyId, name });
  if (existing) {
    res.status(409).json({ success: false, message: 'Department with this name already exists.' });
    return;
  }

  const dept = await Department.create({
    societyId: req.user!.societyId,
    name,
    code,
    description,
    headName,
    contactEmail,
  });

  res.status(201).json({ success: true, data: dept });
}

export async function updateDepartment(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { id } = req.params;
  const dept = await Department.findByIdAndUpdate(
    id,
    {
      name: req.body.name,
      code: req.body.code,
      description: req.body.description,
      headName: req.body.headName,
      contactEmail: req.body.contactEmail,
      isActive: req.body.isActive,
    },
    { new: true, runValidators: true }
  );

  if (!dept) {
    res.status(404).json({ success: false, message: 'Department not found.' });
    return;
  }
  res.json({ success: true, data: dept });
}

export async function deleteDepartment(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { id } = req.params;
  const deleted = await Department.findByIdAndDelete(id);
  if (!deleted) {
    res.status(404).json({ success: false, message: 'Department not found.' });
    return;
  }
  res.json({ success: true, message: 'Department deleted.' });
}
