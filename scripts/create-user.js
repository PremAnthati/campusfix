import mongoose from 'mongoose';
import { Account, hashPassword, normalizeEmail, roles, validPassword } from '../server/accounts.js';
import { connectDatabase } from '../server/db.js';

const [, , rawEmail, role = 'staff'] = process.argv;
const email = normalizeEmail(rawEmail);
const password = process.env.CAMPUSFIX_PASSWORD;

if (!email || !roles.includes(role) || !validPassword(password) || password.length < 15) {
  console.error('Usage: npm run user:create -- <email> [staff|admin]. Set CAMPUSFIX_PASSWORD to 15–128 characters.');
  process.exitCode = 1;
} else {
  try {
    await connectDatabase();
    await Account.init();
    await Account.create({ email, role, passwordHash: await hashPassword(password) });
    console.log(`Created ${role} account ${email}.`);
  } catch (error) {
    console.error(error.code === 11000 ? 'An account with this email already exists.' : 'Could not create the account.');
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
