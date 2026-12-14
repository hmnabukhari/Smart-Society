import mongoose, { Schema, Document, Types } from 'mongoose';
import type { UserRole } from './User';

export interface IChatSuggestedAction {
  label: string;
  route: string;
}

export interface IChatMessage {
  sender: 'user' | 'assistant' | 'system';
  text: string;
  intent?: string;
  aiSource?: 'gemini' | 'assistant-rules' | 'system';
  suggestedActions?: IChatSuggestedAction[];
  createdAt: Date;
}

export interface IChatSession extends Document {
  societyId: Types.ObjectId;
  userId: Types.ObjectId;
  role: Extract<UserRole, 'resident' | 'vendor'>;
  messages: IChatMessage[];
  createdAt: Date;
  updatedAt: Date;
}

const ChatActionSchema = new Schema<IChatSuggestedAction>(
  {
    label: { type: String, required: true, trim: true, maxlength: 60 },
    route: { type: String, required: true, trim: true, maxlength: 300 },
  },
  { _id: false }
);

const ChatMessageSchema = new Schema<IChatMessage>(
  {
    sender: { type: String, enum: ['user', 'assistant', 'system'], required: true },
    text: { type: String, required: true, trim: true, maxlength: 3000 },
    intent: { type: String, default: 'general', maxlength: 60 },
    aiSource: { type: String, enum: ['gemini', 'assistant-rules', 'system'], default: 'assistant-rules' },
    suggestedActions: { type: [ChatActionSchema], default: [] },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const ChatSessionSchema = new Schema<IChatSession>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    role: { type: String, enum: ['resident', 'vendor'], required: true },
    messages: { type: [ChatMessageSchema], default: [] },
  },
  { timestamps: true }
);

export const ChatSession =
  mongoose.models.ChatSession || mongoose.model<IChatSession>('ChatSession', ChatSessionSchema);
