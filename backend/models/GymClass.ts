import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IGymClass extends Document {
  societyId: Types.ObjectId;
  gymName: string;
  facilities: string[];
  membershipDetails: string;
  timings: string;
  className: string;
  trainerName: string;
  trainerContact: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const GymClassSchema = new Schema<IGymClass>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    gymName: { type: String, required: true, trim: true, index: true },
    facilities: { type: [String], default: [] },
    membershipDetails: { type: String, required: true, trim: true },
    timings: { type: String, required: true, trim: true },
    className: { type: String, required: true, trim: true },
    trainerName: { type: String, required: true, trim: true },
    trainerContact: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const GymClass =
  mongoose.models.GymClass || mongoose.model<IGymClass>('GymClass', GymClassSchema);
