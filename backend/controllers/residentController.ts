import bcrypt from 'bcryptjs';
import type { Response } from 'express';
import { Resident } from '../models/Resident';
import { User } from '../models/User';
import { Unit } from '../models/Unit';
import { Society } from '../models/Society';
import {
  notifyResidentAccountDeactivated,
  notifyResidentUnitUpdated,
  notifyResidentWelcome,
} from '../services/emailService';
import type { AuthenticatedRequest } from '../middleware/authMiddleware';

export async function getAllResidents(req: AuthenticatedRequest, res: Response): Promise<void> {
  const search = String(req.query.search || '').trim();
  const block = String(req.query.block || '').trim();

  const filter: Record<string, unknown> = { societyId: req.user!.societyId };
  if (block) {
    filter.block = block;
  }
  if (search) {
    filter.$or = [
      { fullName: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { unitNumber: { $regex: search, $options: 'i' } },
    ];
  }

  const residents = await Resident.find(filter)
    .populate('unitId')
    .populate('userId', 'emailNotificationsEnabled')
    .sort({ block: 1, unitNumber: 1 })
    .lean();

  const data = residents.map((r) => {
    const userObj = r.userId as unknown as { _id?: unknown; emailNotificationsEnabled?: boolean } | null;
    return {
      ...r,
      emailNotificationsEnabled: userObj?.emailNotificationsEnabled !== false,
    };
  });

  res.json({ success: true, data });
}

export async function createResident(req: AuthenticatedRequest, res: Response): Promise<void> {
  const fullName = String(req.body.fullName || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const phone = String(req.body.phone || '').trim();
  const unitId = String(req.body.unitId || '').trim();
  const password = String(req.body.password || 'SmartSociety@2026');

  const existing = await User.findOne({ email });
  if (existing) {
    res.status(409).json({ success: false, message: 'Email is already registered.' });
    return;
  }

  const unit = await Unit.findById(unitId);
  if (!unit) {
    res.status(400).json({ success: false, message: 'Selected residential unit not found.' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    societyId: req.user!.societyId,
    fullName,
    email,
    passwordHash,
    phone,
    role: 'resident',
  });

  const resident = await Resident.create({
    societyId: req.user!.societyId,
    userId: user._id,
    unitId: unit._id,
    fullName,
    email,
    phone,
    address: unit.address,
    block: unit.block,
    unitNumber: unit.unitNumber,
  });

  unit.occupancyStatus = 'occupied';
  await unit.save();

  const society = await Society.findById(req.user!.societyId).select('name').lean();
  void notifyResidentWelcome({
    societyId: req.user!.societyId,
    societyName: society?.name || 'SmartSociety',
    email: resident.email,
    fullName: resident.fullName,
    block: unit.block,
    unitNumber: unit.unitNumber,
    temporaryPassword: password,
  }).catch((err) => console.warn('Admin createResident email error:', err));

  res.status(201).json({ success: true, data: resident });
}

export async function updateResident(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { id } = req.params;
  const resident = await Resident.findById(id);
  if (!resident) {
    res.status(404).json({ success: false, message: 'Resident not found.' });
    return;
  }

  const fullName = String(req.body.fullName || resident.fullName).trim();
  const phone = String(req.body.phone || resident.phone).trim();
  const unitId = req.body.unitId ? String(req.body.unitId).trim() : String(resident.unitId);

  const unitChanged = unitId !== String(resident.unitId);
  if (unitChanged) {
    const newUnit = await Unit.findById(unitId);
    if (!newUnit) {
      res.status(400).json({ success: false, message: 'New unit not found.' });
      return;
    }
    resident.unitId = newUnit._id;
    resident.block = newUnit.block;
    resident.unitNumber = newUnit.unitNumber;
    resident.address = newUnit.address;
    newUnit.occupancyStatus = 'occupied';
    await newUnit.save();
  }

  resident.fullName = fullName;
  resident.phone = phone;
  await resident.save();

  const userUpdate: Record<string, unknown> = { fullName, phone };
  if (typeof req.body.emailNotificationsEnabled === 'boolean') {
    userUpdate.emailNotificationsEnabled = req.body.emailNotificationsEnabled;
  }
  const updatedUser = await User.findByIdAndUpdate(resident.userId, userUpdate, { new: true }).lean();

  if (unitChanged) {
    void notifyResidentUnitUpdated({
      societyId: String(resident.societyId),
      email: resident.email,
      fullName: resident.fullName,
      block: resident.block,
      unitNumber: resident.unitNumber,
    }).catch((err) => console.warn('Unit update email error:', err));
  }

  res.json({
    success: true,
    data: {
      ...resident.toObject(),
      emailNotificationsEnabled: updatedUser?.emailNotificationsEnabled !== false,
    },
  });
}

export async function deleteResident(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { id } = req.params;
  const resident = await Resident.findById(id);
  if (!resident) {
    res.status(404).json({ success: false, message: 'Resident not found.' });
    return;
  }

  void notifyResidentAccountDeactivated({
    societyId: String(resident.societyId),
    email: resident.email,
    fullName: resident.fullName,
  }).catch((err) => console.warn('Resident deactivation email error:', err));

  await User.findByIdAndUpdate(resident.userId, { isActive: false });
  await Resident.findByIdAndDelete(id);

  const remainingInUnit = await Resident.countDocuments({ unitId: resident.unitId });
  if (remainingInUnit === 0) {
    await Unit.findByIdAndUpdate(resident.unitId, { occupancyStatus: 'vacant' });
  }

  res.json({ success: true, message: 'Resident removed successfully.' });
}
