import mongoose from 'mongoose';

const settingSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'shop_settings' },
    shopNameTa: { type: String, default: 'கோபி முறுக்கு' },
    shopNameEn: { type: String, default: 'GOPI MURUKKU' },
    taglineTa: { type: String, default: 'தரமான சுவை! பாரம்பரிய நறுமணம்!' },
    address: { type: String, default: 'தமிழ்நாடு' },
    phone: { type: String, default: '' },
    gstin: { type: String, default: '' },
    fssai: { type: String, default: '' },
    printerType: { type: String, default: '80mm' },
    upiId: { type: String, default: '' },
    billFooterNoteTa: { type: String, default: 'எங்கள் தின்பண்டங்களை வாங்கியதற்கு நன்றி! மீண்டும் வருக!' },
    billFooterNoteEn: { type: String, default: 'Thank you for shopping with us! Visit again!' },
    billPrefix: { type: String, default: 'GM' },
    enableTax: { type: Boolean, default: false }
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

export const Setting = mongoose.model('Setting', settingSchema);
