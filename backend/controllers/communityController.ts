import type { Response } from 'express';
import { Doctor } from '../models/Doctor';
import { Tutor } from '../models/Tutor';
import { GymClass } from '../models/GymClass';
import type { AuthenticatedRequest } from '../middleware/authMiddleware';

// --- DOCTORS ---
export async function getDoctors(req: AuthenticatedRequest, res: Response): Promise<void> {
  const search = String(req.query.search || '').trim();
  const specialization = String(req.query.specialization || '').trim();
  const filter: Record<string, unknown> = { societyId: req.user!.societyId, isActive: true };

  if (specialization) filter.specialization = specialization;
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { specialization: { $regex: search, $options: 'i' } },
      { clinicLocation: { $regex: search, $options: 'i' } },
    ];
  }

  const doctors = await Doctor.find(filter).sort({ name: 1 }).lean();
  res.json({ success: true, data: doctors });
}

export async function createDoctor(req: AuthenticatedRequest, res: Response): Promise<void> {
  const doctor = await Doctor.create({
    societyId: req.user!.societyId,
    name: String(req.body.name || '').trim(),
    specialization: String(req.body.specialization || '').trim(),
    phone: String(req.body.phone || '').trim(),
    email: String(req.body.email || '').trim().toLowerCase(),
    availableTimings: String(req.body.availableTimings || '').trim(),
    clinicLocation: String(req.body.clinicLocation || '').trim(),
  });
  res.status(201).json({ success: true, data: doctor });
}

export async function updateDoctor(req: AuthenticatedRequest, res: Response): Promise<void> {
  const doctor = await Doctor.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });
  if (!doctor) {
    res.status(404).json({ success: false, message: 'Doctor not found.' });
    return;
  }
  res.json({ success: true, data: doctor });
}

export async function deleteDoctor(req: AuthenticatedRequest, res: Response): Promise<void> {
  const deleted = await Doctor.findByIdAndDelete(req.params.id);
  if (!deleted) {
    res.status(404).json({ success: false, message: 'Doctor not found.' });
    return;
  }
  res.json({ success: true, message: 'Doctor removed.' });
}

// --- TUTORS ---
export async function getTutors(req: AuthenticatedRequest, res: Response): Promise<void> {
  const search = String(req.query.search || '').trim();
  const subject = String(req.query.subject || '').trim();
  const filter: Record<string, unknown> = { societyId: req.user!.societyId, isActive: true };

  if (subject) filter.subjects = { $in: [new RegExp(subject, 'i')] };
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { qualification: { $regex: search, $options: 'i' } },
      { subjects: { $elemMatch: { $regex: search, $options: 'i' } } },
    ];
  }

  const tutors = await Tutor.find(filter).sort({ name: 1 }).lean();
  res.json({ success: true, data: tutors });
}

export async function createTutor(req: AuthenticatedRequest, res: Response): Promise<void> {
  const subjectsRaw = req.body.subjects;
  const subjects = Array.isArray(subjectsRaw)
    ? subjectsRaw.map((s) => String(s).trim()).filter(Boolean)
    : String(subjectsRaw || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  const tutor = await Tutor.create({
    societyId: req.user!.societyId,
    name: String(req.body.name || '').trim(),
    subjects,
    qualification: String(req.body.qualification || '').trim(),
    experienceYears: Number(req.body.experienceYears || 0),
    phone: String(req.body.phone || '').trim(),
    email: String(req.body.email || '').trim().toLowerCase(),
    availableTimings: String(req.body.availableTimings || '').trim(),
    feePerMonth: Number(req.body.feePerMonth || 0),
  });
  res.status(201).json({ success: true, data: tutor });
}

export async function updateTutor(req: AuthenticatedRequest, res: Response): Promise<void> {
  const payload = { ...req.body };
  if (typeof payload.subjects === 'string') {
    payload.subjects = payload.subjects
      .split(',')
      .map((s: string) => s.trim())
      .filter(Boolean);
  }
  const tutor = await Tutor.findByIdAndUpdate(req.params.id, payload, {
    new: true,
    runValidators: true,
  });
  if (!tutor) {
    res.status(404).json({ success: false, message: 'Tutor not found.' });
    return;
  }
  res.json({ success: true, data: tutor });
}

export async function deleteTutor(req: AuthenticatedRequest, res: Response): Promise<void> {
  const deleted = await Tutor.findByIdAndDelete(req.params.id);
  if (!deleted) {
    res.status(404).json({ success: false, message: 'Tutor not found.' });
    return;
  }
  res.json({ success: true, message: 'Tutor removed.' });
}

// --- GYMS & FITNESS CLASSES ---
export async function getGyms(req: AuthenticatedRequest, res: Response): Promise<void> {
  const search = String(req.query.search || '').trim();
  const filter: Record<string, unknown> = { societyId: req.user!.societyId, isActive: true };
  if (search) {
    filter.$or = [
      { gymName: { $regex: search, $options: 'i' } },
      { className: { $regex: search, $options: 'i' } },
      { trainerName: { $regex: search, $options: 'i' } },
    ];
  }
  const gyms = await GymClass.find(filter).sort({ gymName: 1 }).lean();
  res.json({ success: true, data: gyms });
}

export async function createGym(req: AuthenticatedRequest, res: Response): Promise<void> {
  const facilitiesRaw = req.body.facilities;
  const facilities = Array.isArray(facilitiesRaw)
    ? facilitiesRaw.map((f) => String(f).trim()).filter(Boolean)
    : String(facilitiesRaw || '')
        .split(',')
        .map((f) => f.trim())
        .filter(Boolean);

  const gym = await GymClass.create({
    societyId: req.user!.societyId,
    gymName: String(req.body.gymName || '').trim(),
    facilities,
    membershipDetails: String(req.body.membershipDetails || '').trim(),
    timings: String(req.body.timings || '').trim(),
    className: String(req.body.className || '').trim(),
    trainerName: String(req.body.trainerName || '').trim(),
    trainerContact: String(req.body.trainerContact || '').trim(),
  });
  res.status(201).json({ success: true, data: gym });
}

export async function updateGym(req: AuthenticatedRequest, res: Response): Promise<void> {
  const payload = { ...req.body };
  if (typeof payload.facilities === 'string') {
    payload.facilities = payload.facilities
      .split(',')
      .map((f: string) => f.trim())
      .filter(Boolean);
  }
  const gym = await GymClass.findByIdAndUpdate(req.params.id, payload, {
    new: true,
    runValidators: true,
  });
  if (!gym) {
    res.status(404).json({ success: false, message: 'Gym listing not found.' });
    return;
  }
  res.json({ success: true, data: gym });
}

export async function deleteGym(req: AuthenticatedRequest, res: Response): Promise<void> {
  const deleted = await GymClass.findByIdAndDelete(req.params.id);
  if (!deleted) {
    res.status(404).json({ success: false, message: 'Gym listing not found.' });
    return;
  }
  res.json({ success: true, message: 'Gym listing removed.' });
}
