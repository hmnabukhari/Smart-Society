import mongoose, { Schema, Document } from 'mongoose';

export interface ISociety extends Document {
  name: string;
  code: string;
  address: string;
  city: string;
  blocks: string[];
  emailNotificationsEnabled: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SocietySchema = new Schema<ISociety>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    address: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    blocks: { type: [String], default: ['Block A', 'Block B', 'Block C'] },
    emailNotificationsEnabled: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Society = mongoose.models.Society || mongoose.model<ISociety>('Society', SocietySchema);
