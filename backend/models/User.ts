import mongoose, { Schema, Document, Types } from 'mongoose';

export type UserRole = 'resident' | 'vendor' | 'admin';

export interface IUser extends Document {
  societyId: Types.ObjectId;
  fullName: string;
  email: string;
  passwordHash: string;
  phone: string;
  role: UserRole;
  avatarUrl?: string;
  emailNotificationsEnabled: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    phone: { type: String, required: true, trim: true },
    role: { type: String, enum: ['resident', 'vendor', 'admin'], required: true, index: true },
    avatarUrl: { type: String, default: '' },
    emailNotificationsEnabled: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const User = mongoose.models.User || mongoose.model<IUser>('User', UserSchema);
