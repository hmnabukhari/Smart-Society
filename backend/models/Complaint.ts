import mongoose, { Schema, Document, Types } from 'mongoose';

export type ComplaintCategory =
  | 'Water supply'
  | 'Electricity'
  | 'Security'
  | 'Waste management'
  | 'Road maintenance'
  | 'Noise'
  | 'General maintenance';

export type ComplaintPriority = 'Low' | 'Medium' | 'High' | 'Critical';

export type ComplaintStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Assigned'
  | 'In Progress'
  | 'Resolved'
  | 'Closed';

export interface IComplaint extends Document {
  societyId: Types.ObjectId;
  residentId: Types.ObjectId;
  departmentId?: Types.ObjectId | null;
  title: string;
  description: string;
  category: ComplaintCategory;
  locationBlock: string;
  unitNumber: string;
  evidenceUrl?: string;
  priority: ComplaintPriority;
  isEmergencyFlagged: boolean;
  aiTriage?: {
    suggestedCategory: string;
    suggestedPriority: string;
    suggestedDepartment: string;
    reason: string;
  };
  status: ComplaintStatus;
  adminNotes?: string;
  resolvedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const ComplaintSchema = new Schema<IComplaint>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    residentId: { type: Schema.Types.ObjectId, ref: 'Resident', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    category: {
      type: String,
      enum: [
        'Water supply',
        'Electricity',
        'Security',
        'Waste management',
        'Road maintenance',
        'Noise',
        'General maintenance',
      ],
      required: true,
      index: true,
    },
    locationBlock: { type: String, required: true, trim: true, index: true },
    unitNumber: { type: String, required: true, trim: true },
    evidenceUrl: { type: String, default: '' },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical'],
      default: 'Medium',
      index: true,
    },
    isEmergencyFlagged: { type: Boolean, default: false, index: true },
    aiTriage: {
      suggestedCategory: { type: String, default: '' },
      suggestedPriority: { type: String, default: '' },
      suggestedDepartment: { type: String, default: '' },
      reason: { type: String, default: '' },
    },
    status: {
      type: String,
      enum: ['Submitted', 'Under Review', 'Assigned', 'In Progress', 'Resolved', 'Closed'],
      default: 'Submitted',
      index: true,
    },
    adminNotes: { type: String, default: '' },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const Complaint =
  mongoose.models.Complaint || mongoose.model<IComplaint>('Complaint', ComplaintSchema);
