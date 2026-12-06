import bcrypt from 'bcryptjs';
import { User } from '../models/index.js';

export async function ensureDevelopmentAdmin() {
  if (process.env.NODE_ENV === 'production') return;
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || !password) {
    console.warn('[ADMIN SETUP] Missing ADMIN_EMAIL or ADMIN_PASSWORD in server/.env. Run npm run admin:setup after configuring them.');
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12) {
    console.warn('[ADMIN SETUP] ADMIN_EMAIL must be valid and ADMIN_PASSWORD must have at least 12 characters.');
    return;
  }
  const existing = await User.findOne({ email }).select('+password');
  if (existing && existing.role !== 'admin') {
    console.error(`[ADMIN SETUP] ${email} is already a customer. Choose another ADMIN_EMAIL (will not promote users automatically).`);
    return;
  }
  if (!existing) {
    await User.create({ name: 'FITNESSO Admin', email, password: await bcrypt.hash(password, 12), role: 'admin', isActive: true });
    console.log(`[ADMIN SETUP] Admin created: ${email}`);
  } else {
    const matches = await bcrypt.compare(password, existing.password || '');
    if (!matches || !existing.isActive) {
      existing.password = await bcrypt.hash(password, 12);
      existing.isActive = true;
      await existing.save();
      console.log(`[ADMIN SETUP] Admin password synced with .env: ${email}`);
    } else {
      console.log(`[ADMIN SETUP] Admin ready: ${email}`);
    }
  }
}
