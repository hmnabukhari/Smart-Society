import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IVendorAvailability {
  isAvailable: boolean;
  days: string[];
  startHour: string;
  endHour: string;
}

export interface IVendor extends Document {
  societyId: Types.ObjectId;
  userId: Types.ObjectId;
  categoryId: Types.ObjectId;
  businessName: string;
  description: string;
  contactPhone: string;
  contactEmail: string;
  profilePicture?: string;
  basePrice: number;
  priceUnit: string;
  availability: IVendorAvailability;
  averageRating: number;
  totalReviews: number;
  completedJobs: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const VendorSchema = new Schema<IVendor>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'ServiceCategory', required: true, index: true },
    businessName: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    contactPhone: { type: String, required: true, trim: true },
    contactEmail: { type: String, required: true, lowercase: true, trim: true },
    profilePicture: { type: String, default: '' },
    basePrice: { type: Number, required: true, min: 0 },
    priceUnit: { type: String, default: 'per visit' },
    availability: {
      isAvailable: { type: Boolean, default: true },
      days: {
        type: [String],
        default: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      },
      startHour: { type: String, default: '09:00' },
      endHour: { type: String, default: '18:00' },
    },
    averageRating: { type: Number, default: 0, min: 0, max: 5, index: true },
    totalReviews: { type: Number, default: 0, min: 0 },
    completedJobs: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

VendorSchema.index({ societyId: 1, categoryId: 1, isActive: 1 });

export const Vendor = mongoose.models.Vendor || mongoose.model<IVendor>('Vendor', VendorSchema);
