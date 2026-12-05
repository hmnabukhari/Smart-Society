import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IServiceCategory extends Document {
  societyId: Types.ObjectId;
  name: string;
  slug: string;
  description: string;
  icon: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ServiceCategorySchema = new Schema<IServiceCategory>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, lowercase: true, trim: true },
    description: { type: String, required: true, trim: true },
    icon: { type: String, default: 'Wrench' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

ServiceCategorySchema.index({ societyId: 1, slug: 1 }, { unique: true });

export const ServiceCategory =
  mongoose.models.ServiceCategory || mongoose.model<IServiceCategory>('ServiceCategory', ServiceCategorySchema);
