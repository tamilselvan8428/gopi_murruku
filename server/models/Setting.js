import mongoose from 'mongoose';

const settingSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'shop_settings' },
    shopNameTa: { type: String, default: 'நந்தினி ஸ்நாக்ஸ்' },
    shopNameEn: { type: String, default: 'NANDHINI SNACKS' },
    taglineTa: { type: String, default: 'சுவைகளின் அரசி' },
    address: { type: String, default: 'காட்டூர் வீதி, டி என் பாளையம், கோபி, ஈரோடு- 638506' },
    phone: { type: String, default: '89738 47743' },
    gstin: { type: String, default: '' },
    fssai: { type: String, default: '' },
    printerType: { type: String, default: '80mm' },
    upiId: { type: String, default: '' },
    billFooterNoteTa: { type: String, default: 'எங்கள் தின்பண்டங்களை வாங்கியதற்கு நன்றி! மீண்டும் வருக!' },
    billFooterNoteEn: { type: String, default: 'Thank you for shopping with us! Visit again!' },
    billPrefix: { type: String, default: 'NS' },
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
