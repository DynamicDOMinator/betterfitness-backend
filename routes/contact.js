const express = require("express");
const Contact = require("../models/Contact");
const router = express.Router();

// POST /contact - Create a new contact
router.post("/", async (req, res) => {
  try {
    const { name, email, phone, message } = req.body;

    const contact = new Contact({
      name,
      email,
      phone,
      message
    });

    const savedContact = await contact.save();

    res.status(201).json({
      success: true,
      message: "Contact created successfully",
    });
  } catch (error) {
    console.error("Error creating contact:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message
    });
  }
});

// GET /contact - Get all contacts
router.get("/", async (req, res) => {
  try {
    const contacts = await Contact.find().sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      message: "Contacts retrieved successfully",
      data: contacts,
      count: contacts.length
    });
  } catch (error) {
    console.error("Error retrieving contacts:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message
    });
  }
});

module.exports = router;