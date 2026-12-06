import '../config/env.js';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { connectDB } from '../config/db.js';
import { User } from '../models/index.js';

// Run from the server directory: npm run admin:setup
try {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Set a valid ADMIN_EMAIL in server/.env (e.g. admin@fitnesso.local).');
  }
  if (!password || password.length < 12) {
    throw new Error('Set ADMIN_PASSWORD to a new password of at least 12 characters in server/.env.');
  }
  await connectDB();
  const existing = await User.findOne({ email });
  if (existing && existing.role !== 'admin') {
    throw new Error('This email already belongs to a customer. Use a different ADMIN_EMAIL; no account was modified.');
  }
  const hash = await bcrypt.hash(password, 12);
  if (existing) {
    await User.updateOne({ _id: existing._id, role: 'admin' }, { $set: { password: hash, isActive: true } });
    console.log('Admin password updated successfully.');
  } else {
    await User.create({ name: 'FITNESSO Admin', email, password: hash, role: 'admin', isActive: true });
    console.log('Admin account created successfully.');
  }
  const verified = await User.findOne({ email }).select('+password');
  if (!verified || verified.role !== 'admin' || !await bcrypt.compare(password, verified.password)) throw new Error('Post-setup verification failed');
  console.log(`Admin verified in database ${mongoose.connection.name}: ${email}`);
} catch (error) {
  console.error(`Admin setup failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
