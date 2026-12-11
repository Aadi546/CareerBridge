import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getCollections } from '../config/db.js';

export function publicUser(user) {
  return { _id: user._id.toString(), name: user.name, email: user.email, role: user.role };
}

function session(user) {
  return {
    user: publicUser(user),
    token: jwt.sign({}, process.env.JWT_SECRET, {
      subject: user._id.toString(), expiresIn: '1d', algorithm: 'HS256',
    }),
  };
}

export async function register(req, res) {
  const { name, email, password, role } = req.body || {};
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100 ||
      typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72 ||
      !['applicant', 'provider'].includes(role)) {
    return res.status(400).json({ message: 'Enter a name, valid email, applicant/provider role, and a password of at least 8 characters (maximum 72 UTF-8 bytes).' });
  }
  const { users } = getCollections();
  const normalizedEmail = email.trim().toLowerCase();
  if (await users.findOne({ email: normalizedEmail })) {
    return res.status(409).json({ message: 'This email is already registered.' });
  }
  const user = {
    name: name.trim(), email: normalizedEmail, password: await bcrypt.hash(password, 12), role,
    applicantProfile: { phone: '', education: '', college: '', graduationYear: '', skills: [] },
    companyProfile: { companyName: '', description: '', website: '', location: '' },
    createdAt: new Date(),
  };
  try {
    const result = await users.insertOne(user);
    user._id = result.insertedId;
    res.status(201).json({ message: 'Registration successful.', ...session(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'This email is already registered.' });
    throw error;
  }
}

export async function login(req, res) {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || email.length > 254 ||
      !password || Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ message: 'Enter your email and password.' });
  }
  const user = await getCollections().users.findOne({ email: email.trim().toLowerCase() });
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ message: 'Invalid email or password.' });
  }
  res.json({ message: 'Login successful.', ...session(user) });
}

export function me(req, res) {
  res.json({ user: publicUser(req.user) });
}
