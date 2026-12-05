import mongoose, { Schema, Document, Types } from 'mongoose';

export type BookingStatus =
  | 'Pending'
  | 'Accepted'
  | 'Rejected'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled';

export interface IBooking extends Document {
  societyId: Types.ObjectId;
  residentId: Types.ObjectId;
  vendorId: Types.ObjectId;
  categoryId: Types.ObjectId;
  problemDescription: string;
  aiDetectedCategory?: string;
  scheduledDate: string; // YYYY-MM-DD
  timeSlot: string;      // e.g. "10:00 - 12:00"
  estimatedPrice: number;
  status: BookingStatus;
  vendorNotes?: string;
  cancellationReason?: string;
  hasReview: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const BookingSchema = new Schema<IBooking>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    residentId: { type: Schema.Types.ObjectId, ref: 'Resident', required: true, index: true },
    vendorId: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'ServiceCategory', required: true, index: true },
    problemDescription: { type: String, required: true, trim: true, maxlength: 1000 },
    aiDetectedCategory: { type: String, default: '' },
    scheduledDate: { type: String, required: true, trim: true },
    timeSlot: { type: String, required: true, trim: true },
    estimatedPrice: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['Pending', 'Accepted', 'Rejected', 'In Progress', 'Completed', 'Cancelled'],
      default: 'Pending',
      index: true,
    },
    vendorNotes: { type: String, default: '' },
    cancellationReason: { type: String, default: '' },
    hasReview: { type: Boolean, default: false },
  },
  { timestamps: true }
);

BookingSchema.index({ vendorId: 1, scheduledDate: 1, timeSlot: 1 });

export const Booking = mongoose.models.Booking || mongoose.model<IBooking>('Booking', BookingSchema);
