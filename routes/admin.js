const express = require('express');
const { body, validationResult } = require('express-validator');
const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const User = require('../models/User');
const { authenticateToken, requireRole } = require('../middleware/auth');
const router = express.Router();

// Validation rules for login
const loginValidation = [
  body('username')
    .notEmpty()
    .withMessage('Username is required')
    .trim(),
  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long')
];

// Admin login route
router.post('/login', loginValidation, async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { username, password } = req.body;

    // Find admin by username
    const admin = await Admin.findOne({ username });
    if (!admin) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Check if admin is active
    if (!admin.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Admin account is deactivated'
      });
    }

    // Compare password
    const isPasswordValid = await admin.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Update last login
    admin.lastLogin = new Date();
    await admin.save();

    // Generate JWT token
    const token = jwt.sign(
      { 
        adminId: admin._id,
        username: admin.username,
        role: admin.role
      },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn: '24h' }
    );

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        token,
        admin: {
          id: admin._id,
          username: admin.username,
          email: admin.email,
          role: admin.role,
          lastLogin: admin.lastLogin
        }
      }
    });

  } catch (error) {
    console.error('Admin login error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

// Get admin profile (protected route)
router.get('/profile', authenticateToken, async (req, res) => {
  try {
    res.status(200).json({
      success: true,
      message: 'Profile retrieved successfully',
      data: {
        admin: {
          id: req.admin._id,
          username: req.admin.username,
          email: req.admin.email,
          role: req.admin.role,
          lastLogin: req.admin.lastLogin,
          createdAt: req.admin.createdAt
        }
      }
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

// Get all users (admin only)
router.get('/users', authenticateToken, requireRole(['admin', 'super_admin']), async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const users = await User.find()
      .select('-__v')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const totalUsers = await User.countDocuments();
    const totalPages = Math.ceil(totalUsers / limit);

    // Add image URL and expiration info to each user
    const usersWithDetails = users.map(user => {
      const userObj = user.toObject();
      
      // Add image URL if image exists
      if (userObj.image && userObj.image.filename) {
        userObj.image.url = `${req.protocol}://${req.get('host')}/uploads/${userObj.image.filename}`;
      }
      
      // Add expiration information
      userObj.expirationDate = user.expirationDate;
      userObj.isExpired = user.isExpired;
      userObj.daysRemaining = user.daysRemaining;
      
      return userObj;
    });

    res.status(200).json({
      success: true,
      message: 'Users retrieved successfully',
      data: usersWithDetails,
      pagination: {
        currentPage: page,
        totalPages,
        totalUsers,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1
      }
    });

  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

// Validation for updating user plan
const updateUserPlanValidation = [
  body('planName')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Plan name must be between 2 and 100 characters'),
  body('duration')
    .optional()
    .trim()
    .isLength({ max: 50 })
    .withMessage('Duration cannot exceed 50 characters'),
  body('price')
    .optional()
    .isNumeric()
    .withMessage('Price must be a number')
    .custom((value) => {
      if (value < 0) {
        throw new Error('Price cannot be negative');
      }
      return true;
    }),
  body('startDate')
    .optional()
    .isISO8601()
    .withMessage('Start date must be a valid date'),
  body('changeReason')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Change reason cannot exceed 200 characters')
];

// Update user plan (admin only)
router.put('/users/:id/plan', authenticateToken, requireRole(['admin', 'super_admin']), updateUserPlanValidation, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { id } = req.params;
    const { planName, duration, price, startDate, changeReason } = req.body;

    // Find the user
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check if at least one field is provided for update
    if (!planName && !duration && price === undefined && !startDate && !changeReason) {
      return res.status(400).json({
        success: false,
        message: 'At least one field must be provided for update'
      });
    }

    // Save current plan to history before updating
    const historyEntry = {
      planName: user.planName,
      duration: user.duration,
      price: user.price,
      startDate: user.createdAt,
      expirationDate: user.expirationDate,
      changedBy: req.admin.username,
      changeReason: changeReason || 'Plan updated by admin',
      createdAt: new Date()
    };

    // Add to history
    user.planHistory.push(historyEntry);

    // Update only provided fields
    if (planName) user.planName = planName;
    if (duration) user.duration = duration;
    if (price !== undefined) user.price = price;

    // If startDate is provided, use it; otherwise keep current createdAt for calculation
    const newStartDate = startDate ? new Date(startDate) : user.createdAt;
    
    // Recalculate expiration date if duration was updated or startDate was provided
    if (duration || startDate) {
      const expirationDate = new Date(newStartDate);
      const currentDuration = duration || user.duration;
      const durationLower = currentDuration.toLowerCase();
      
      if (durationLower.includes('1 month')) {
        expirationDate.setMonth(expirationDate.getMonth() + 1);
      } else if (durationLower.includes('3 month')) {
        expirationDate.setMonth(expirationDate.getMonth() + 3);
      } else if (durationLower.includes('6 month')) {
        expirationDate.setMonth(expirationDate.getMonth() + 6);
      } else {
        // Default to 1 month if duration format is not recognized
        expirationDate.setMonth(expirationDate.getMonth() + 1);
      }

      user.expirationDate = expirationDate;
    }

    // Save the updated user
    await user.save();

    // Prepare response with image URL
    const userObj = user.toObject();
    if (userObj.image && userObj.image.filename) {
      userObj.image.url = `${req.protocol}://${req.get('host')}/uploads/${userObj.image.filename}`;
    }

    // Add expiration information
    userObj.expirationDate = user.expirationDate;
    userObj.isExpired = user.isExpired;
    userObj.daysRemaining = user.daysRemaining;

    res.status(200).json({
      success: true,
      message: 'User plan updated successfully',
      data: userObj
    });

  } catch (error) {
    console.error('Update user plan error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Validation for cancelling user plan
const cancelUserPlanValidation = [
  body('cancellationReason')
    .notEmpty()
    .withMessage('Cancellation reason is required')
    .trim()
    .isLength({ max: 500 })
    .withMessage('Cancellation reason cannot exceed 500 characters'),
  body('refundAmount')
    .optional()
    .isNumeric()
    .withMessage('Refund amount must be a number')
    .custom((value) => {
      if (value < 0) {
        throw new Error('Refund amount cannot be negative');
      }
      return true;
    }),
  body('refundStatus')
    .optional()
    .isIn(['pending', 'processed', 'declined', 'not_applicable'])
    .withMessage('Invalid refund status')
];

// Cancel user plan (admin only)
router.put('/users/:id/cancel', authenticateToken, requireRole(['admin', 'super_admin']), cancelUserPlanValidation, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const userId = req.params.id;
    const { cancellationReason, refundAmount = 0, refundStatus = 'not_applicable' } = req.body;

    // Find the user
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check if plan is already cancelled
    if (user.planStatus === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: 'User plan is already cancelled'
      });
    }

    // Save current plan to history before cancelling
    user.planHistory.push({
      planName: user.planName,
      duration: user.duration,
      price: user.price,
      startDate: user.createdAt,
      expirationDate: user.expirationDate,
      changedBy: req.admin.username,
      changeReason: `Plan cancelled: ${cancellationReason}`,
      createdAt: new Date()
    });

    // Update plan status and cancellation details
    user.planStatus = 'cancelled';
    user.cancellationDetails = {
      cancelledAt: new Date(),
      cancelledBy: req.admin.username,
      cancellationReason: cancellationReason,
      refundAmount: refundAmount,
      refundStatus: refundStatus
    };

    await user.save();

    // Prepare response object
    const userObj = {
      _id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      planName: user.planName,
      duration: user.duration,
      price: user.price,
      planStatus: user.planStatus,
      cancellationDetails: user.cancellationDetails,
      expirationDate: user.expirationDate,
      isExpired: user.isExpired,
      daysRemaining: user.daysRemaining,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt
    };

    // Add image URL if image exists
    if (user.image && user.image.filename) {
      userObj.imageUrl = `${req.protocol}://${req.get('host')}/uploads/${user.image.filename}`;
    }

    res.status(200).json({
      success: true,
      message: 'User plan cancelled successfully',
      data: userObj
    });

  } catch (error) {
    console.error('Cancel user plan error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Delete user (admin only)
router.delete('/users/:id', authenticateToken, requireRole(['admin', 'super_admin']), async (req, res) => {
  try {
    const userId = req.params.id;

    const user = await User.findByIdAndDelete(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'User deleted successfully',
      data: { deletedUser: user }
    });

  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

// Validation rules for username change
const usernameChangeValidation = [
  body('newUsername')
    .notEmpty()
    .withMessage('New username is required')
    .trim()
    .isLength({ min: 3, max: 50 })
    .withMessage('Username must be between 3 and 50 characters')
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage('Username can only contain letters, numbers, and underscores'),
  body('currentPassword')
    .notEmpty()
    .withMessage('Current password is required for verification')
];

// Validation rules for password change
const passwordChangeValidation = [
  body('currentPassword')
    .notEmpty()
    .withMessage('Current password is required'),
  body('newPassword')
    .isLength({ min: 6 })
    .withMessage('New password must be at least 6 characters long')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('New password must contain at least one uppercase letter, one lowercase letter, and one number'),
  body('confirmPassword')
    .custom((value, { req }) => {
      if (value !== req.body.newPassword) {
        throw new Error('Password confirmation does not match new password');
      }
      return true;
    })
];

// Route to change admin username
router.put('/change-username', authenticateToken, usernameChangeValidation, async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { newUsername, currentPassword } = req.body;
    const adminId = req.admin._id;

    // Get current admin with password
    const admin = await Admin.findById(adminId);
    if (!admin) {
      return res.status(404).json({
        success: false,
        message: 'Admin not found'
      });
    }

    // Verify current password
    const isPasswordValid = await admin.comparePassword(currentPassword);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect'
      });
    }

    // Check if new username already exists
    const existingAdmin = await Admin.findOne({ 
      username: newUsername, 
      _id: { $ne: adminId } 
    });
    if (existingAdmin) {
      return res.status(409).json({
        success: false,
        message: 'Username already exists'
      });
    }

    // Update username
    admin.username = newUsername;
    await admin.save();

    res.json({
      success: true,
      message: 'Username updated successfully',
      data: {
        username: admin.username,
        updatedAt: admin.updatedAt
      }
    });

  } catch (error) {
    console.error('Change username error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

// Route to change admin password
router.put('/change-password', authenticateToken, passwordChangeValidation, async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { currentPassword, newPassword } = req.body;
    const adminId = req.admin._id;

    // Get current admin with password
    const admin = await Admin.findById(adminId);
    if (!admin) {
      return res.status(404).json({
        success: false,
        message: 'Admin not found'
      });
    }

    // Verify current password
    const isPasswordValid = await admin.comparePassword(currentPassword);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect'
      });
    }

    // Check if new password is different from current password
    const isSamePassword = await admin.comparePassword(newPassword);
    if (isSamePassword) {
      return res.status(400).json({
        success: false,
        message: 'New password must be different from current password'
      });
    }

    // Update password (will be hashed by pre-save middleware)
    admin.password = newPassword;
    await admin.save();

    res.json({
      success: true,
      message: 'Password updated successfully',
      data: {
        updatedAt: admin.updatedAt
      }
    });

  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

// Analytics endpoint for subscription metrics
router.get('/analytics', authenticateToken, requireRole(['admin', 'super_admin']), async (req, res) => {
  try {
    const users = await User.find({});
    const currentDate = new Date();
    
    // Helper function to calculate days between dates
    const daysBetween = (date1, date2) => {
      const diffTime = Math.abs(date2 - date1);
      return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    };

    // Helper function to get month key for MRR calculation
    const getMonthKey = (date) => {
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    };

    // 1. Renewal Rate Calculation
    const expiredUsers = users.filter(user => {
      if (user.planStatus === 'cancelled') return false;
      return user.expirationDate && new Date(user.expirationDate) < currentDate;
    });

    const renewedUsers = users.filter(user => {
      return user.planHistory && user.planHistory.length > 1;
    });

    const renewalRate = expiredUsers.length > 0 ? 
      ((renewedUsers.length / (expiredUsers.length + renewedUsers.length)) * 100).toFixed(2) : 0;

    // 2. Average Subscription Duration
    let totalDurationDays = 0;
    let activeSubscriptions = 0;

    users.forEach(user => {
      if (user.startDate && user.expirationDate) {
        const duration = daysBetween(new Date(user.startDate), new Date(user.expirationDate));
        totalDurationDays += duration;
        activeSubscriptions++;
      }
    });

    const averageSubscriptionDuration = activeSubscriptions > 0 ? 
      (totalDurationDays / activeSubscriptions).toFixed(1) : 0;

    // 3. Revenue per Plan
    const revenuePerPlan = {};
    const planCounts = {};

    users.forEach(user => {
      if (user.planName && user.price) {
        const planName = user.planName;
        if (!revenuePerPlan[planName]) {
          revenuePerPlan[planName] = 0;
          planCounts[planName] = 0;
        }
        revenuePerPlan[planName] += user.price;
        planCounts[planName]++;
      }
    });

    // Calculate average revenue per plan type
    const avgRevenuePerPlan = {};
    Object.keys(revenuePerPlan).forEach(plan => {
      avgRevenuePerPlan[plan] = {
        totalRevenue: revenuePerPlan[plan],
        userCount: planCounts[plan],
        averageRevenue: (revenuePerPlan[plan] / planCounts[plan]).toFixed(2)
      };
    });

    // 4. MRR (Monthly Recurring Revenue)
    const mrrByMonth = {};
    let currentMRR = 0;

    users.forEach(user => {
      if (user.price && user.startDate && user.planStatus === 'active') {
        // Calculate monthly revenue based on plan duration
        let monthlyRevenue = 0;
        
        if (user.duration) {
          const durationLower = user.duration.toLowerCase();
          if (durationLower.includes('month')) {
            const months = parseInt(durationLower.match(/\d+/)?.[0] || 1);
            monthlyRevenue = user.price / months;
          } else if (durationLower.includes('year')) {
            const years = parseInt(durationLower.match(/\d+/)?.[0] || 1);
            monthlyRevenue = user.price / (years * 12);
          } else if (durationLower.includes('week')) {
            const weeks = parseInt(durationLower.match(/\d+/)?.[0] || 1);
            monthlyRevenue = (user.price / weeks) * 4.33; // Average weeks per month
          } else {
            // Default to treating as monthly if unclear
            monthlyRevenue = user.price;
          }
        } else {
          monthlyRevenue = user.price; // Default to monthly
        }

        currentMRR += monthlyRevenue;

        // Track MRR by month for historical data
        const startMonth = getMonthKey(new Date(user.startDate));
        if (!mrrByMonth[startMonth]) {
          mrrByMonth[startMonth] = 0;
        }
        mrrByMonth[startMonth] += monthlyRevenue;
      }
    });

    // 5. Lifetime Value per Client
    const lifetimeValues = [];
    let totalLifetimeValue = 0;

    users.forEach(user => {
      let userLifetimeValue = 0;
      
      // For cancelled users, only count plan history (current price is set to 0)
      // For active users, count current price + plan history
      if (user.planStatus === 'cancelled') {
        // Only add historical plan values for cancelled users
        if (user.planHistory && user.planHistory.length > 0) {
          user.planHistory.forEach(historyEntry => {
            if (historyEntry.price) {
              userLifetimeValue += historyEntry.price;
            }
          });
        }
      } else {
        // For active users, add current plan value
        if (user.price) {
          userLifetimeValue += user.price;
        }
        
        // Add historical plan values
        if (user.planHistory && user.planHistory.length > 0) {
          user.planHistory.forEach(historyEntry => {
            if (historyEntry.price) {
              userLifetimeValue += historyEntry.price;
            }
          });
        }
      }

      if (userLifetimeValue > 0) {
        lifetimeValues.push(userLifetimeValue);
        totalLifetimeValue += userLifetimeValue;
      }
    });

    const averageLifetimeValue = lifetimeValues.length > 0 ? 
      (totalLifetimeValue / lifetimeValues.length).toFixed(2) : 0;

    // Additional metrics
    const totalUsers = users.length;
    const activeUsers = users.filter(user => user.planStatus === 'active').length;
    const cancelledUsers = users.filter(user => user.planStatus === 'cancelled').length;
    const expiredUsersCount = users.filter(user => user.planStatus === 'expired' || 
      (user.expirationDate && new Date(user.expirationDate) < currentDate && user.planStatus !== 'cancelled')).length;

    // Calculate total revenue and refunds
    let totalRevenue = 0;
    let totalRefunds = 0;

    users.forEach(user => {
      // For cancelled users, only count plan history (current price is set to 0)
      // For active users, count current price + plan history
      if (user.planStatus === 'cancelled') {
        // Only add historical plan revenue for cancelled users
        if (user.planHistory && user.planHistory.length > 0) {
          user.planHistory.forEach(historyEntry => {
            if (historyEntry.price) {
              totalRevenue += historyEntry.price;
            }
          });
        }
      } else {
        // For active users, add current plan revenue
        if (user.price) {
          totalRevenue += user.price;
        }
        
        // Add historical plan revenue
        if (user.planHistory && user.planHistory.length > 0) {
          user.planHistory.forEach(historyEntry => {
            if (historyEntry.price) {
              totalRevenue += historyEntry.price;
            }
          });
        }
      }

      // Add refund amounts from cancellations
      if (user.cancellationDetails && user.cancellationDetails.refundAmount) {
        totalRefunds += user.cancellationDetails.refundAmount;
      }
    });

    const totalRevenueAfterRefunds = totalRevenue - totalRefunds;

    res.json({
      success: true,
      data: {
        renewalRate: {
          percentage: parseFloat(renewalRate),
          renewedUsers: renewedUsers.length,
          expiredUsers: expiredUsers.length,
          description: "Percentage of users who renewed their subscription after expiration"
        },
        averageSubscriptionDuration: {
          days: parseFloat(averageSubscriptionDuration),
          months: (parseFloat(averageSubscriptionDuration) / 30).toFixed(1),
          description: "Average duration of active subscriptions"
        },
        revenuePerPlan: {
          breakdown: avgRevenuePerPlan,
          description: "Revenue breakdown by plan type"
        },
        monthlyRecurringRevenue: {
          current: parseFloat(currentMRR.toFixed(2)),
          byMonth: mrrByMonth,
          description: "Monthly recurring revenue from active subscriptions"
        },
        lifetimeValue: {
          average: parseFloat(averageLifetimeValue),
          total: parseFloat(totalLifetimeValue.toFixed(2)),
          clientCount: lifetimeValues.length,
          description: "Average and total lifetime value per client"
        },
        summary: {
           totalUsers,
           activeUsers,
           cancelledUsers,
           expiredUsers: expiredUsersCount,
           totalRevenue: parseFloat(totalRevenue.toFixed(2)),
           totalRefunds: parseFloat(totalRefunds.toFixed(2)),
           totalRevenueAfterRefunds: parseFloat(totalRevenueAfterRefunds.toFixed(2)),
           generatedAt: currentDate.toISOString()
         }
      }
    });

  } catch (error) {
    console.error('Analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Error generating analytics data'
    });
  }
});

// Charts data endpoint for analytics dashboard
router.get('/charts', authenticateToken, requireRole(['admin', 'super_admin']), async (req, res) => {
  try {
    const users = await User.find({});
    const currentDate = new Date();

    // Helper function to get month key
    const getMonthKey = (date) => {
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    };

    // Helper function to get month name
    const getMonthName = (monthKey) => {
      const [year, month] = monthKey.split('-');
      const date = new Date(year, month - 1);
      return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    };

    // 1. Revenue Over Time (Line Graph Data)
    const revenueOverTime = {};
    
    users.forEach(user => {
      // Process current plan revenue (only for active users)
      if (user.planStatus === 'active' && user.startDate && user.price) {
        const monthKey = getMonthKey(new Date(user.startDate));
        if (!revenueOverTime[monthKey]) {
          revenueOverTime[monthKey] = 0;
        }
        revenueOverTime[monthKey] += user.price;
      }

      // Process historical plan revenue
      if (user.planHistory && user.planHistory.length > 0) {
        user.planHistory.forEach(historyEntry => {
          if (historyEntry.startDate && historyEntry.price) {
            const monthKey = getMonthKey(new Date(historyEntry.startDate));
            if (!revenueOverTime[monthKey]) {
              revenueOverTime[monthKey] = 0;
            }
            revenueOverTime[monthKey] += historyEntry.price;
          }
        });
      }
    });

    // Sort and format revenue data
    const sortedRevenueData = Object.keys(revenueOverTime)
      .sort()
      .map(monthKey => ({
        month: getMonthName(monthKey),
        monthKey: monthKey,
        revenue: revenueOverTime[monthKey]
      }));

    // 2. Active Users Per Plan (Bar Chart Data)
    const activeUsersByPlan = {};
    
    users.forEach(user => {
      if (user.planStatus === 'active' && user.planName) {
        if (!activeUsersByPlan[user.planName]) {
          activeUsersByPlan[user.planName] = 0;
        }
        activeUsersByPlan[user.planName]++;
      }
    });

    const activeUsersBarData = Object.keys(activeUsersByPlan).map(planName => ({
      planName: planName,
      activeUsers: activeUsersByPlan[planName]
    }));

    // 3. Churn vs New Signups (Pie Chart Data)
    const currentMonth = getMonthKey(currentDate);
    const lastMonth = getMonthKey(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1));
    const twoMonthsAgo = getMonthKey(new Date(currentDate.getFullYear(), currentDate.getMonth() - 2));

    // Count new signups (users created in the last 3 months)
    let newSignups = 0;
    let churnedUsers = 0;

    users.forEach(user => {
      const createdMonth = getMonthKey(new Date(user.createdAt));
      
      // Count new signups in last 3 months
      if (createdMonth === currentMonth || createdMonth === lastMonth || createdMonth === twoMonthsAgo) {
        newSignups++;
      }

      // Count churned users (cancelled in last 3 months)
      if (user.planStatus === 'cancelled' && user.cancellationDetails && user.cancellationDetails.cancelledAt) {
        const cancelledMonth = getMonthKey(new Date(user.cancellationDetails.cancelledAt));
        if (cancelledMonth === currentMonth || cancelledMonth === lastMonth || cancelledMonth === twoMonthsAgo) {
          churnedUsers++;
        }
      }
    });

    const churnVsSignupsPieData = [
      {
        label: 'New Signups',
        value: newSignups,
        percentage: newSignups + churnedUsers > 0 ? ((newSignups / (newSignups + churnedUsers)) * 100).toFixed(1) : 0
      },
      {
        label: 'Churned Users',
        value: churnedUsers,
        percentage: newSignups + churnedUsers > 0 ? ((churnedUsers / (newSignups + churnedUsers)) * 100).toFixed(1) : 0
      }
    ];

    // Additional metrics for context
    const totalActiveUsers = users.filter(user => user.planStatus === 'active').length;
    const totalCancelledUsers = users.filter(user => user.planStatus === 'cancelled').length;
    const churnRate = totalActiveUsers + totalCancelledUsers > 0 ? 
      ((totalCancelledUsers / (totalActiveUsers + totalCancelledUsers)) * 100).toFixed(1) : 0;

    res.json({
      success: true,
      data: {
        revenueOverTime: {
          chartType: 'line',
          data: sortedRevenueData,
          totalRevenue: sortedRevenueData.reduce((sum, item) => sum + item.revenue, 0),
          description: 'Monthly revenue trends over time'
        },
        activeUsersByPlan: {
          chartType: 'bar',
          data: activeUsersBarData,
          totalActiveUsers: activeUsersBarData.reduce((sum, item) => sum + item.activeUsers, 0),
          description: 'Distribution of active users across different plans'
        },
        churnVsSignups: {
          chartType: 'pie',
          data: churnVsSignupsPieData,
          period: 'Last 3 months',
          churnRate: parseFloat(churnRate),
          description: 'Comparison of new signups vs churned users'
        },
        metadata: {
          generatedAt: currentDate.toISOString(),
          totalUsers: users.length,
          dataRange: {
            earliest: users.length > 0 ? new Date(Math.min(...users.map(u => new Date(u.createdAt)))).toISOString() : null,
            latest: currentDate.toISOString()
          }
        }
      }
    });

  } catch (error) {
    console.error('Charts data error:', error);
    res.status(500).json({
      success: false,
      message: 'Error generating charts data'
    });
  }
});

// Logout route (optional - mainly for client-side token removal)
router.post('/logout', authenticateToken, async (req, res) => {
  try {
    // In a stateless JWT system, logout is typically handled client-side
    // by removing the token. This endpoint can be used for logging purposes.
    
    res.status(200).json({
      success: true,
      message: 'Logout successful'
    });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

module.exports = router;