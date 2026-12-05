import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ITutor extends Document {
  societyId: Types.ObjectId;
  name: string;
  subjects: string[];
  qualification: string;
  experienceYears: number;
  phone: string;
  email: string;
  availableTimings: string;
  feePerMonth: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const TutorSchema = new Schema<ITutor>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    name: { type: String, required: true, trim: true },
    subjects: { type: [String], required: true, index: true },
    qualification: { type: String, required: true, trim: true },
    experienceYears: { type: Number, required: true, min: 0 },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    availableTimings: { type: String, required: true, trim: true },
    feePerMonth: { type: Number, required: true, min: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Tutor = mongoose.models.Tutor || mongoose.model<ITutor>('Tutor', TutorSchema);
