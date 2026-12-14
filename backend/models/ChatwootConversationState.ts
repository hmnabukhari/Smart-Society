import mongoose, { Schema, Document } from 'mongoose';

export interface IChatwootTurn {
  role: 'user' | 'assistant';
  text: string;
  timestamp: Date;
}

export interface IChatwootConversationState extends Document {
  conversationId: number;
  accountId: number;
  inboxId?: number;
  channel: 'website' | 'whatsapp' | 'other';
  contactId?: number;
  contactName?: string;
  contactPhone?: string;
  handoffActive: boolean;
  handoffReason?: string;
  assignedAgentId?: number | null;
  assignedTeamId?: number | null;
  conversationStatus: 'open' | 'pending' | 'resolved' | 'snoozed';
  recentHistory: IChatwootTurn[];
  lastInboundMessageId?: number;
  lastOutboundMessageId?: number;
  lastInboundAt?: Date;
  handoffTriggeredAt?: Date;
  resumedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ChatwootTurnSchema = new Schema<IChatwootTurn>(
  {
    role: { type: String, enum: ['user', 'assistant'], required: true },
    text: { type: String, required: true, maxlength: 2000 },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const ChatwootConversationStateSchema = new Schema<IChatwootConversationState>(
  {
    conversationId: { type: Number, required: true, unique: true, index: true },
    accountId: { type: Number, required: true, index: true },
    inboxId: { type: Number, index: true },
    channel: {
      type: String,
      enum: ['website', 'whatsapp', 'other'],
      default: 'website',
    },
    contactId: { type: Number },
    contactName: { type: String, default: '', trim: true },
    contactPhone: { type: String, default: '', trim: true },
    handoffActive: { type: Boolean, default: false, index: true },
    handoffReason: { type: String, default: '' },
    assignedAgentId: { type: Number, default: null },
    assignedTeamId: { type: Number, default: null },
    conversationStatus: {
      type: String,
      enum: ['open', 'pending', 'resolved', 'snoozed'],
      default: 'pending',
    },
    recentHistory: { type: [ChatwootTurnSchema], default: [] },
    lastInboundMessageId: { type: Number },
    lastOutboundMessageId: { type: Number },
    lastInboundAt: { type: Date },
    handoffTriggeredAt: { type: Date },
    resumedAt: { type: Date },
  },
  { timestamps: true }
);

export const ChatwootConversationState =
  mongoose.models.ChatwootConversationState ||
  mongoose.model<IChatwootConversationState>(
    'ChatwootConversationState',
    ChatwootConversationStateSchema
  );
