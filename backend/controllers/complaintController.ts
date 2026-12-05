import type { Response } from 'express';
import { Complaint } from '../models/Complaint';
import { Department } from '../models/Department';
import { Resident } from '../models/Resident';
import { triageComplaintWithAI } from '../services/aiService';
import { processImageUpload } from '../services/uploadService';
import {
  notifyComplaintSubmitted,
  notifyComplaintUpdated,
} from '../services/emailService';
import {
  COMPLAINT_STATUSES,
  detectEmergencyComplaint,
  normalizeComplaintCategory,
  normalizeComplaintPriority,
} from '../utils/validationRules';
import type { AuthenticatedRequest } from '../middleware/authMiddleware';

export async function createComplaint(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user?.residentId) {
    res.status(403).json({ success: false, message: 'Only residents can submit complaints.' });
    return;
  }

  const resident = await Resident.findById(req.user.residentId).lean();
  if (!resident) {
    res.status(404).json({ success: false, message: 'Resident record not found.' });
    return;
  }

  const title = String(req.body.title || '').trim();
  const description = String(req.body.description || '').trim();
  const locationBlock = String(req.body.locationBlock || resident.block).trim();
  const unitNumber = String(req.body.unitNumber || resident.unitNumber).trim();
  const evidenceUrl = req.body.evidenceUrl
    ? await processImageUpload(String(req.body.evidenceUrl), 'smartsociety/complaints')
    : '';

  const departments = await Department.find({ societyId: req.user.societyId, isActive: true }).lean();
  const deptNames = departments.map((d) => d.name);

  // Run AI triage + deterministic emergency override
  const triage = await triageComplaintWithAI(title, description, deptNames);
  const emergencyCheck = detectEmergencyComplaint(title, description);

  const requestedCategory = req.body.category
    ? normalizeComplaintCategory(String(req.body.category))
    : normalizeComplaintCategory(triage.category);

  const priority = normalizeComplaintPriority(
    req.body.priority ? String(req.body.priority) : triage.priority,
    emergencyCheck.isEmergency || triage.isEmergencyFlagged
  );

  const isEmergencyFlagged = emergencyCheck.isEmergency || priority === 'Critical';
  const suggestedDept = departments.find(
    (d) => d.name.toLowerCase() === triage.department.toLowerCase()
  );

  const complaint = await Complaint.create({
    societyId: req.user.societyId,
    residentId: resident._id,
    departmentId: suggestedDept?._id || null,
    title,
    description,
    category: requestedCategory,
    locationBlock,
    unitNumber,
    evidenceUrl,
    priority,
    isEmergencyFlagged,
    aiTriage: {
      suggestedCategory: triage.category,
      suggestedPriority: triage.priority,
      suggestedDepartment: triage.department,
      reason: triage.reason,
    },
    status: suggestedDept ? 'Assigned' : 'Submitted',
  });

  const populated = await Complaint.findById(complaint._id)
    .populate('residentId', 'fullName block unitNumber phone email')
    .populate('departmentId', 'name code headName contactEmail')
    .lean();

  void notifyComplaintSubmitted({
    societyId: req.user.societyId,
    complaintId: String(complaint._id),
    title,
    description,
    category: requestedCategory,
    priority,
    isEmergencyFlagged,
    locationBlock,
    unitNumber,
    residentEmail: resident.email,
    residentName: resident.fullName,
    departmentName: suggestedDept?.name,
    departmentEmail: suggestedDept?.contactEmail,
  }).catch((err) => console.warn('Complaint submitted email error:', err));

  res.status(201).json({ success: true, data: populated });
}

export async function getComplaints(req: AuthenticatedRequest, res: Response): Promise<void> {
  const status = String(req.query.status || '').trim();
  const priority = String(req.query.priority || '').trim();
  const category = String(req.query.category || '').trim();
  const block = String(req.query.block || '').trim();

  const filter: Record<string, unknown> = { societyId: req.user!.societyId };
  if (req.user!.role === 'resident') {
    filter.residentId = req.user!.residentId;
  }
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (category) filter.category = category;
  if (block) filter.locationBlock = block;

  const complaints = await Complaint.find(filter)
    .populate('residentId', 'fullName block unitNumber phone email')
    .populate('departmentId', 'name code headName')
    .sort({ isEmergencyFlagged: -1, createdAt: -1 })
    .lean();

  res.json({ success: true, data: complaints });
}

export async function updateComplaintAdmin(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { id } = req.params;
  const complaint = await Complaint.findById(id);
  if (!complaint) {
    res.status(404).json({ success: false, message: 'Complaint not found.' });
    return;
  }

  const previousDeptId = complaint.departmentId ? String(complaint.departmentId) : '';
  const previousStatus = complaint.status;
  const previousNotes = complaint.adminNotes || '';

  if (req.body.departmentId !== undefined) {
    if (req.body.departmentId) {
      const dept = await Department.findById(String(req.body.departmentId));
      if (!dept) {
        res.status(400).json({ success: false, message: 'Selected department not found.' });
        return;
      }
      complaint.departmentId = dept._id;
      if (complaint.status === 'Submitted' || complaint.status === 'Under Review') {
        complaint.status = 'Assigned';
      }
    } else {
      complaint.departmentId = null;
    }
  }

  if (req.body.status) {
    const nextStatus = String(req.body.status) as (typeof COMPLAINT_STATUSES)[number];
    if (!COMPLAINT_STATUSES.includes(nextStatus)) {
      res.status(400).json({ success: false, message: 'Invalid complaint status.' });
      return;
    }
    complaint.status = nextStatus;
    if (nextStatus === 'Resolved' || nextStatus === 'Closed') {
      complaint.resolvedAt = complaint.resolvedAt || new Date();
    }
  }

  if (req.body.priority) {
    complaint.priority = normalizeComplaintPriority(
      String(req.body.priority),
      complaint.isEmergencyFlagged
    );
  }

  if (req.body.adminNotes !== undefined) {
    complaint.adminNotes = String(req.body.adminNotes).trim();
  }

  await complaint.save();

  const populated = await Complaint.findById(complaint._id)
    .populate('residentId', 'fullName block unitNumber phone email')
    .populate('departmentId', 'name code headName contactEmail')
    .lean();

  const newDeptId = complaint.departmentId ? String(complaint.departmentId) : '';
  const departmentChanged = Boolean(newDeptId && newDeptId !== previousDeptId);
  const statusOrNotesChanged =
    complaint.status !== previousStatus || (complaint.adminNotes || '') !== previousNotes;

  const popRes = populated?.residentId as unknown as { fullName?: string; email?: string } | undefined;
  const popDept = populated?.departmentId as unknown as {
    name?: string;
    contactEmail?: string;
  } | null;

  if (popRes?.email && (departmentChanged || statusOrNotesChanged)) {
    void notifyComplaintUpdated({
      societyId: String(complaint.societyId),
      title: complaint.title,
      category: complaint.category,
      priority: complaint.priority,
      status: complaint.status,
      locationBlock: complaint.locationBlock,
      unitNumber: complaint.unitNumber,
      adminNotes: complaint.adminNotes,
      residentEmail: popRes.email,
      residentName: popRes.fullName || 'Resident',
      departmentName: popDept?.name,
      departmentEmail: popDept?.contactEmail,
      departmentChanged,
      statusOrNotesChanged,
    }).catch((err) => console.warn('Complaint updated email error:', err));
  }

  res.json({ success: true, data: populated });
}
