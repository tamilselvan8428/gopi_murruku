import mongoose from 'mongoose';

const staffPaymentSchema = new mongoose.Schema(
  {
    staffId: { type: mongoose.Schema.Types.ObjectId, ref: 'Staff', required: true, index: true },
    date: { type: String, required: true }, // YYYY-MM-DD
    amount: { type: Number, required: true, min: 0 },
    paymentMode: {
      type: String,
      enum: ['GPay', 'PhonePe', 'Cash'],
      required: true
    },
    note: { type: String, trim: true, default: '' }
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_, ret) => {
        ret.id = ret._id.toString();
        ret.staffId = ret.staffId?.toString();
        delete ret.__v;
        return ret;
      }
    }
  }
);

export const StaffPayment = mongoose.model('StaffPayment', staffPaymentSchema);
