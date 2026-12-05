import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IDoctor extends Document {
  societyId: Types.ObjectId;
  name: string;
  specialization: string;
  phone: string;
  email: string;
  availableTimings: string;
  clinicLocation: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DoctorSchema = new Schema<IDoctor>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    name: { type: String, required: true, trim: true },
    specialization: { type: String, required: true, trim: true, index: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    availableTimings: { type: String, required: true, trim: true },
    clinicLocation: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Doctor = mongoose.models.Doctor || mongoose.model<IDoctor>('Doctor', DoctorSchema);
