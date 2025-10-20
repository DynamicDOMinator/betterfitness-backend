const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    // Connect to local MongoDB with bettrfitness database
    const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/bettrfitness';
    
    const conn = await mongoose.connect(mongoURI);

    console.log(`MongoDB Connected: ${conn.connection.host}`);
    console.log(`Database: ${conn.connection.name}`);
  } catch (error) {
    console.error('Error connecting to MongoDB:', error.message);
    console.log('Make sure MongoDB is running on your system...');
    // Don't exit the process, just log the error
  }
};

module.exports = connectDB;