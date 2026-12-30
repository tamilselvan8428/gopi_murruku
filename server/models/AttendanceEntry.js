import mongoose from 'mongoose';

const attendanceEntrySchema = new mongoose.Schema(
  {
    staffId: { type: mongoose.Schema.Types.ObjectId, ref: 'Staff', required: true, index: true },
    date: { type: String, required: true }, // YYYY-MM-DD
    status: {
      type: String,
      enum: ['Present', 'Half Day', 'Absent'],
      default: 'Present'
    },
    salaryAmount: { type: Number, required: true, min: 0 },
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

export const AttendanceEntry = mongoose.model('AttendanceEntry', attendanceEntrySchema);
