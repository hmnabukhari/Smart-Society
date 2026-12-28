import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IWhatsAppTurn {
  role: 'user' | 'assistant';
  text: string;
  timestamp: Date;
}

export interface IWhatsAppConversation extends Document {
  chatId: string;
  phoneNormalized: string;
  channel: 'whatsapp';
  sessionName: string;
  userId?: Types.ObjectId | null;
  userRole?: 'resident' | 'vendor' | 'admin' | null;
  contactName: string;
  recentHistory: IWhatsAppTurn[];
  processedMessageIds: string[];
  handoffActive: boolean;
  handoffReason: string;
  lastMessageAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const WhatsAppTurnSchema = new Schema<IWhatsAppTurn>(
  {
    role: { type: String, enum: ['user', 'assistant'], required: true },
    text: { type: String, required: true, maxlength: 2000 },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const WhatsAppConversationSchema = new Schema<IWhatsAppConversation>(
  {
    chatId: { type: String, required: true, unique: true, index: true, trim: true },
    phoneNormalized: { type: String, required: true, index: true, trim: true },
    channel: { type: String, enum: ['whatsapp'], default: 'whatsapp' },
    sessionName: { type: String, default: 'default', trim: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    userRole: { type: String, enum: ['resident', 'vendor', 'admin'], default: null },
    contactName: { type: String, default: '', trim: true, maxlength: 120 },
    recentHistory: { type: [WhatsAppTurnSchema], default: [] },
    processedMessageIds: { type: [String], default: [] },
    handoffActive: { type: Boolean, default: false },
    handoffReason: { type: String, default: '', maxlength: 300 },
    lastMessageAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const WhatsAppConversation =
  mongoose.models.WhatsAppConversation ||
  mongoose.model<IWhatsAppConversation>('WhatsAppConversation', WhatsAppConversationSchema);
