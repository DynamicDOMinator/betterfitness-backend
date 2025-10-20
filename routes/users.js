const express = require("express");
const { body, validationResult } = require("express-validator");
const multer = require("multer");
const User = require("../models/User");
const upload = require("../middleware/upload");
const router = express.Router();

// Validation rules
const userValidation = [
  body("name")
    .notEmpty()
    .withMessage("Name is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("Name must be between 2 and 100 characters")
    .trim(),

  body("email")
    .isEmail()
    .withMessage("Please provide a valid email address")
    .normalizeEmail(),

  body("phone").notEmpty().withMessage("Phone number is required"),

  body("planName")
    .notEmpty()
    .withMessage("Plan name is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("Plan name must be between 2 and 100 characters")
    .trim(),

  body("duration")
    .notEmpty()
    .withMessage("Duration is required")
    .isLength({ max: 50 })
    .withMessage("Duration cannot exceed 50 characters")
    .trim(),

  body("price")
    .notEmpty()
    .withMessage("Price is required")
    .isNumeric()
    .withMessage("Price must be a number")
    .custom((value) => {
      if (parseFloat(value) < 0) {
        throw new Error("Price cannot be negative");
      }
      return true;
    }),
];

// POST /users - Create a new user with image upload
router.post("/", upload.single("image"), userValidation, async (req, res) => {
  try {
    console.log("Request body:", req.body);
    console.log("Request file:", req.file);

    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      console.log("Validation errors:", errors.array());
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: errors.array(),
      });
    }

    // Check if image was uploaded
    if (!req.file) {
      console.log("No file uploaded");
      return res.status(400).json({
        success: false,
        message: "Image is required",
      });
    }

    const { name, email, phone, planName, duration, price } = req.body;
    console.log("Creating user with:", { name, email, phone, planName, duration, price });

    // Email uniqueness validation removed - users can register multiple times with same email

    // Create new user
    const newUser = new User({
      name,
      email,
      phone,
      planName,
      duration,
      price: parseFloat(price), // Convert to number
      image: {
        filename: req.file.filename,
        originalName: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size,
        path: req.file.path,
      },
    });

    console.log("Saving user to database...");
    // Save user to database
    const savedUser = await newUser.save();
    console.log("User saved successfully:", savedUser._id);

    // Return success response (excluding sensitive image path)
    res.status(201).json({
      success: true,
      message: "User created successfully",
    });
  } catch (error) {
    console.error("Error creating user:", error);
    console.error("Error stack:", error.stack);

    // Handle mongoose validation errors
    if (error.name === "ValidationError") {
      const validationErrors = Object.values(error.errors).map((err) => ({
        field: err.path,
        message: err.message,
      }));

      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validationErrors,
      });
    }

    // Duplicate key error handling removed - allowing multiple users with same email

    // Handle multer errors
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({
          success: false,
          message: "File size too large. Maximum size is 10MB",
        });
      }
    }

    // Generic server error
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
});

// GET /users - Get all users (optional endpoint for testing)
router.get("/", async (req, res) => {
  try {
    const users = await User.find().select("-image.path"); // Exclude file path for security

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
      
      // Update plan status based on expiration and cancellation
      if (user.planStatus === 'cancelled') {
        userObj.planStatus = 'cancelled';
        // For cancelled plans, set price to 0 in the response
        userObj.price = 0;
      } else if (user.isExpired) {
        userObj.planStatus = 'expired';
      } else {
        userObj.planStatus = 'active';
      }
      
      // Include cancellation details if plan is cancelled
      if (user.planStatus === 'cancelled' && user.cancellationDetails) {
        userObj.cancellationDetails = user.cancellationDetails;
      }
      
      return userObj;
    });

    res.status(200).json({
      success: true,
      message: "Users retrieved successfully",
      data: usersWithDetails,
    });
  } catch (error) {
    console.error("Error fetching users:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
});

module.exports = router;
