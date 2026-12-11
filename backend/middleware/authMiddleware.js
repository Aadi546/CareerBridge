import jwt from 'jsonwebtoken';
import { ObjectId } from 'mongodb';
import { getCollections } from '../config/db.js';

export async function authenticate(req, res, next) {
  const header = req.get('Authorization') || '';
  if (!header.startsWith('Bearer ')) return res.status(401).json({ message: 'Please log in.' });
  let payload;
  try {
    payload = jwt.verify(header.slice(7), process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (typeof payload.sub !== 'string' || !/^[a-f\d]{24}$/i.test(payload.sub)) throw new Error('Invalid subject');
  } catch {
    return res.status(401).json({ message: 'Session expired or invalid. Please log in again.' });
  }
  // Load the current role from MongoDB rather than trusting frontend input.
  const user = await getCollections().users.findOne({ _id: new ObjectId(payload.sub) });
  if (!user) return res.status(401).json({ message: 'Account no longer exists. Please log in again.' });
  req.user = user;
  next();
}
