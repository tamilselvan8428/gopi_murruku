import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    code: { type: String, trim: true, default: '' },
    nameEn: { type: String, required: true, trim: true },
    nameTa: { type: String, required: true, trim: true },
    category: { type: String, default: 'savory' },
    unit: { type: String, default: 'கிலோ' },
    unitEn: { type: String, default: 'kg' },
    price: { type: Number, required: true, min: 0 }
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

export const Product = mongoose.model('Product', productSchema);
