import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IUnit extends Document {
  societyId: Types.ObjectId;
  block: string;
  unitNumber: string;
  floor: number;
  unitType: 'Apartment' | 'Townhouse' | 'Penthouse' | 'Studio';
  address: string;
  occupancyStatus: 'occupied' | 'vacant';
  createdAt: Date;
  updatedAt: Date;
}

const UnitSchema = new Schema<IUnit>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    block: { type: String, required: true, trim: true },
    unitNumber: { type: String, required: true, trim: true },
    floor: { type: Number, required: true, min: 0 },
    unitType: {
      type: String,
      enum: ['Apartment', 'Townhouse', 'Penthouse', 'Studio'],
      default: 'Apartment',
    },
    address: { type: String, required: true, trim: true },
    occupancyStatus: { type: String, enum: ['occupied', 'vacant'], default: 'vacant' },
  },
  { timestamps: true }
);

UnitSchema.index({ societyId: 1, block: 1, unitNumber: 1 }, { unique: true });

export const Unit = mongoose.models.Unit || mongoose.model<IUnit>('Unit', UnitSchema);
