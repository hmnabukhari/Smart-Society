import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ISupportChatTurn {
  role: 'user' | 'assistant';
  text: string;
  timestamp: Date;
}

export interface ISupportChatSession extends Document {
  userId: Types.ObjectId;
  channel: 'website' | 'whatsapp' | 'other';
  userRole: 'resident' | 'vendor' | 'admin';
  recentHistory: ISupportChatTurn[];
  handoffActive: boolean;
  handoffReason: string;
  lastMessageAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const SupportChatTurnSchema = new Schema<ISupportChatTurn>(
  {
    role: { type: String, enum: ['user', 'assistant'], required: true },
    text: { type: String, required: true, maxlength: 2000 },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const SupportChatSessionSchema = new Schema<ISupportChatSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    channel: {
      type: String,
      enum: ['website', 'whatsapp', 'other'],
      default: 'website',
    },
    userRole: {
      type: String,
      enum: ['resident', 'vendor', 'admin'],
      required: true,
    },
    recentHistory: { type: [SupportChatTurnSchema], default: [] },
    handoffActive: { type: Boolean, default: false },
    handoffReason: { type: String, default: '' },
    lastMessageAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// One active session history per authenticated user + channel (website now, whatsapp-ready later)
SupportChatSessionSchema.index({ userId: 1, channel: 1 }, { unique: true });

export const SupportChatSession =
  mongoose.models.SupportChatSession ||
  mongoose.model<ISupportChatSession>('SupportChatSession', SupportChatSessionSchema);
