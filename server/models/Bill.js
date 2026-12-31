import mongoose from 'mongoose';

const billItemSchema = new mongoose.Schema(
  {
    productId: { type: String, default: '' },
    code: { type: String, default: '' },
    nameTa: { type: String, default: '-' },
    nameEn: { type: String, default: '-' },
    unit: { type: String, default: 'கிலோ' },
    unitEn: { type: String, default: 'kg' },
    price: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 }
  },
  { _id: false }
);

const billSchema = new mongoose.Schema(
  {
    billNumber: { type: String, required: true, unique: true, index: true },
    date: { type: String, required: true },
    time: { type: String, required: true },
    fullDateStr: { type: String, default: '' },
    timestamp: { type: Number, default: () => Date.now() },
    customerName: { type: String, default: '' },
    customerKey: { type: String, default: '', index: true },
    customerPhone: { type: String, default: '' },
    items: { type: [billItemSchema], default: [] },
    subtotal: { type: Number, required: true, min: 0 },
    previousBalance: { type: Number, default: 0 },
    netTotal: { type: Number, default: 0 },
    amountPaid: { type: Number, default: 0 },
    balanceAfter: { type: Number, default: 0 },
    affectsOldBalance: { type: Boolean, default: true },
    discount: { type: Number, default: 0 },
    taxRate: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, required: true, min: 0 },
    paymentMode: { type: String, default: 'cash' },
    cashier: { type: String, default: 'Admin' }
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_, ret) => {
        ret.id = ret._id.toString();
        delete ret.__v;
        return ret;
      }
    }
  }
);

export const Bill = mongoose.model('Bill', billSchema);
