import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IResident extends Document {
  societyId: Types.ObjectId;
  userId: Types.ObjectId;
  unitId: Types.ObjectId;
  fullName: string;
  email: string;
  phone: string;
  address: string;
  block: string;
  unitNumber: string;
  profileImage?: string;
  moveInDate: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ResidentSchema = new Schema<IResident>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    unitId: { type: Schema.Types.ObjectId, ref: 'Unit', required: true, index: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    block: { type: String, required: true, trim: true },
    unitNumber: { type: String, required: true, trim: true },
    profileImage: { type: String, default: '' },
    moveInDate: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const Resident = mongoose.models.Resident || mongoose.model<IResident>('Resident', ResidentSchema);
