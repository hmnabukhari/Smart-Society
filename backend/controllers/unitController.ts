import type { Request, Response } from 'express';
import { Unit } from '../models/Unit';
import { Society } from '../models/Society';
import type { AuthenticatedRequest } from '../middleware/authMiddleware';

export async function getPublicUnits(_req: Request, res: Response): Promise<void> {
  const units = await Unit.find({}).sort({ block: 1, unitNumber: 1 }).lean();
  res.json({ success: true, data: units });
}

export async function createUnit(req: AuthenticatedRequest, res: Response): Promise<void> {
  const society = await Society.findById(req.user!.societyId);
  if (!society) {
    res.status(404).json({ success: false, message: 'Society not found.' });
    return;
  }

  const block = String(req.body.block || '').trim();
  const unitNumber = String(req.body.unitNumber || '').trim().toUpperCase();
  const floor = Number(req.body.floor || 1);
  const unitType = String(req.body.unitType || 'Apartment');
  const address = String(req.body.address || `${block}, Unit ${unitNumber}, ${society.name}`).trim();

  const duplicate = await Unit.findOne({ societyId: society._id, block, unitNumber });
  if (duplicate) {
    res.status(409).json({ success: false, message: `Unit ${unitNumber} in ${block} already exists.` });
    return;
  }

  const unit = await Unit.create({
    societyId: society._id,
    block,
    unitNumber,
    floor,
    unitType,
    address,
    occupancyStatus: req.body.occupancyStatus === 'occupied' ? 'occupied' : 'vacant',
  });

  res.status(201).json({ success: true, data: unit });
}

export async function updateUnit(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { id } = req.params;
  const unit = await Unit.findByIdAndUpdate(
    id,
    {
      block: req.body.block,
      unitNumber: req.body.unitNumber,
      floor: req.body.floor,
      unitType: req.body.unitType,
      address: req.body.address,
      occupancyStatus: req.body.occupancyStatus,
    },
    { new: true, runValidators: true }
  );
  if (!unit) {
    res.status(404).json({ success: false, message: 'Unit not found.' });
    return;
  }
  res.json({ success: true, data: unit });
}

export async function deleteUnit(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { id } = req.params;
  const deleted = await Unit.findByIdAndDelete(id);
  if (!deleted) {
    res.status(404).json({ success: false, message: 'Unit not found.' });
    return;
  }
  res.json({ success: true, message: 'Unit deleted.' });
}
