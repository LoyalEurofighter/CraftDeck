import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from './config.js';
import { store } from './store.js';

export function needsSetup() {
  return store.getUsers().length === 0;
}

export async function createInitialAdmin(username, password) {
  if (!needsSetup()) {
    throw new Error('Admin account already configured');
  }
  if (!username || username.trim().length < 2) {
    throw new Error('Username must be at least 2 characters');
  }
  if (!password || password.length < 6) {
    throw new Error('Password must be at least 6 characters');
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const user = store.addUser({
    id: crypto.randomUUID(),
    username: username.trim(),
    passwordHash,
    role: 'admin',
    createdAt: new Date().toISOString(),
  });
  return { user: sanitizeUser(user), token: signToken(user) };
}

export async function login(username, password) {
  const user = store.findUserByUsername(username || '');
  if (!user) {
    throw new Error('Invalid username or password');
  }
  const ok = await bcrypt.compare(password || '', user.passwordHash);
  if (!ok) {
    throw new Error('Invalid username or password');
  }
  return { user: sanitizeUser(user), token: signToken(user) };
}

export async function changePassword(userId, currentPassword, newPassword) {
  const user = store.findUserById(userId);
  if (!user) throw new Error('User not found');
  const ok = await bcrypt.compare(currentPassword || '', user.passwordHash);
  if (!ok) throw new Error('Current password is incorrect');
  if (!newPassword || newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters');
  }
  const passwordHash = await bcrypt.hash(newPassword, 10);
  store.updateUser(userId, { passwordHash });
}

export function signToken(user) {
  return jwt.sign(
    { sub: user.id, username: user.username, role: user.role },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

export function sanitizeUser(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const queryToken = req.query.token;
  const token = header.startsWith('Bearer ')
    ? header.slice(7)
    : typeof queryToken === 'string'
    ? queryToken
    : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
  req.user = payload;
  next();
}
