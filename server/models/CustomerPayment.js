import mongoose from 'mongoose';

const customerPaymentSchema = new mongoose.Schema(
  {
    customerName: { type: String, required: true, trim: true },
    customerKey: { type: String, required: true, index: true },
    date: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    entryType: {
      type: String,
      enum: ['payment', 'add'],
      default: 'payment'
    },
    paymentMode: {
      type: String,
      enum: ['Cash', 'GPay', 'PhonePe', 'Manual'],
      default: 'Cash'
    },
    note: { type: String, trim: true, default: '' }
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

export const CustomerPayment = mongoose.model('CustomerPayment', customerPaymentSchema);
