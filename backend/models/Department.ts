import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IDepartment extends Document {
  societyId: Types.ObjectId;
  name: string;
  code: string;
  description: string;
  headName: string;
  contactEmail: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DepartmentSchema = new Schema<IDepartment>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    description: { type: String, default: '', trim: true },
    headName: { type: String, required: true, trim: true },
    contactEmail: { type: String, required: true, lowercase: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

DepartmentSchema.index({ societyId: 1, name: 1 }, { unique: true });

export const Department =
  mongoose.models.Department || mongoose.model<IDepartment>('Department', DepartmentSchema);
