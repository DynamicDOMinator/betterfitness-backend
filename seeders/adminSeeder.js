const mongoose = require('mongoose');
const Admin = require('../models/Admin');
require('dotenv').config();

const seedAdmin = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/bettrfitness');
    console.log('Connected to MongoDB');

    // Check if admin already exists
    const existingAdmin = await Admin.findOne({ username: 'admin' });
    if (existingAdmin) {
      console.log('Admin user already exists');
      return;
    }

    // Create default admin user
    const adminData = {
      username: 'admin',
      email: 'admin@bettrfitness.com',
      password: 'admin123', // This will be hashed automatically by the pre-save middleware
      role: 'super_admin',
      isActive: true
    };

    const admin = new Admin(adminData);
    await admin.save();

    console.log('Admin user created successfully:');
    console.log('Username: admin');
    console.log('Email: admin@bettrfitness.com');
    console.log('Password: admin123');
    console.log('Role: super_admin');

  } catch (error) {
    console.error('Error seeding admin:', error);
  } finally {
    // Close the connection
    await mongoose.connection.close();
    console.log('Database connection closed');
  }
};

// Run the seeder if this file is executed directly
if (require.main === module) {
  seedAdmin();
}

module.exports = seedAdmin;