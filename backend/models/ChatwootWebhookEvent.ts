import mongoose, { Schema, Document } from 'mongoose';

export type WebhookEventProcessStatus =
  | 'processing'
  | 'processed'
  | 'ignored'
  | 'handoff'
  | 'failed';

export interface IChatwootWebhookEvent extends Document {
  eventKey: string;
  eventType: string;
  accountId?: number;
  conversationId?: number;
  messageId?: number;
  channel: string;
  status: WebhookEventProcessStatus;
  reason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ChatwootWebhookEventSchema = new Schema<IChatwootWebhookEvent>(
  {
    eventKey: { type: String, required: true, unique: true, index: true },
    eventType: { type: String, required: true, trim: true },
    accountId: { type: Number },
    conversationId: { type: Number, index: true },
    messageId: { type: Number, index: true },
    channel: { type: String, default: 'unknown', trim: true },
    status: {
      type: String,
      enum: ['processing', 'processed', 'ignored', 'handoff', 'failed'],
      default: 'processing',
    },
    reason: { type: String, default: '' },
  },
  { timestamps: true }
);

// Automatically expire deduplication logs after 30 days to keep MongoDB compact
ChatwootWebhookEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });

export const ChatwootWebhookEvent =
  mongoose.models.ChatwootWebhookEvent ||
  mongoose.model<IChatwootWebhookEvent>('ChatwootWebhookEvent', ChatwootWebhookEventSchema);
