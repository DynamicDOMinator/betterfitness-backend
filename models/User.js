const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    maxlength: [100, 'Name cannot exceed 100 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    lowercase: true,
    trim: true,
    match: [
      /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
      'Please enter a valid email address'
    ]
  },
  phone: {
    type: String,
    required: [true, 'Phone number is required'],
    trim: true
  },
  image: {
    filename: {
      type: String,
      required: [true, 'Image filename is required']
    },
    originalName: {
      type: String,
      required: [true, 'Original image name is required']
    },
    mimetype: {
      type: String,
      required: [true, 'Image mimetype is required']
    },
    size: {
      type: Number,
      required: [true, 'Image size is required'],
      max: [10485760, 'Image size cannot exceed 10MB'] // 10MB in bytes
    },
    path: {
      type: String,
      required: [true, 'Image path is required']
    }
  },
  planName: {
    type: String,
    required: [true, 'Plan name is required'],
    trim: true,
    maxlength: [100, 'Plan name cannot exceed 100 characters']
  },
  duration: {
    type: String,
    required: [true, 'Duration is required'],
    trim: true,
    maxlength: [50, 'Duration cannot exceed 50 characters']
  },
  price: {
    type: Number,
    required: [true, 'Price is required'],
    min: [0, 'Price cannot be negative']
  },
  expirationDate: {
    type: Date,
    required: false
  },
  planHistory: [{
    planName: {
      type: String,
      required: true
    },
    duration: {
      type: String,
      required: true
    },
    price: {
      type: Number,
      required: true
    },
    startDate: {
      type: Date,
      required: true
    },
    expirationDate: {
      type: Date,
      required: true
    },
    changedBy: {
      type: String,
      required: true,
      default: 'system'
    },
    changeReason: {
      type: String,
      default: 'Plan update'
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  planStatus: {
    type: String,
    enum: ['active', 'cancelled', 'expired'],
    default: 'active'
  },
  cancellationDetails: {
    cancelledAt: {
      type: Date
    },
    cancelledBy: {
      type: String
    },
    cancellationReason: {
      type: String,
      maxlength: [500, 'Cancellation reason cannot exceed 500 characters']
    },
    refundAmount: {
      type: Number,
      min: [0, 'Refund amount cannot be negative'],
      default: 0
    },
    refundStatus: {
      type: String,
      enum: ['pending', 'processed', 'declined', 'not_applicable'],
      default: 'not_applicable'
    }
  }
}, {
  timestamps: true
});

// Method to calculate expiration date based on duration
userSchema.methods.calculateExpirationDate = function() {
  const startDate = this.createdAt || new Date();
  const expirationDate = new Date(startDate);
  
  // Parse duration and add to start date
  const duration = this.duration.toLowerCase();
  
  if (duration.includes('1 month')) {
    expirationDate.setMonth(expirationDate.getMonth() + 1);
  } else if (duration.includes('3 month')) {
    expirationDate.setMonth(expirationDate.getMonth() + 3);
  } else if (duration.includes('6 month')) {
    expirationDate.setMonth(expirationDate.getMonth() + 6);
  } else {
    // Default to 1 month if duration format is not recognized
    expirationDate.setMonth(expirationDate.getMonth() + 1);
  }
  
  return expirationDate;
};

// Pre-save middleware to automatically set expiration date
userSchema.pre('save', function(next) {
  if (this.isNew || this.isModified('duration') || this.isModified('createdAt')) {
    this.expirationDate = this.calculateExpirationDate();
  }
  next();
});

// Virtual property to check if subscription is expired
userSchema.virtual('isExpired').get(function() {
  // If plan is cancelled, consider it as expired
  if (this.planStatus === 'cancelled') {
    return true;
  }
  return new Date() > this.expirationDate;
});

// Virtual property to get days remaining
userSchema.virtual('daysRemaining').get(function() {
  // If plan is cancelled, no days remaining
  if (this.planStatus === 'cancelled') {
    return 0;
  }
  
  const now = new Date();
  const expiration = this.expirationDate;
  const diffTime = expiration - now;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays > 0 ? diffDays : 0;
});

// Include virtuals when converting to JSON
userSchema.set('toJSON', { virtuals: true });
userSchema.set('toObject', { virtuals: true });

// Index for faster queries (removing duplicate email index)
userSchema.index({ phone: 1 });
userSchema.index({ expirationDate: 1 });

module.exports = mongoose.model('User', userSchema);