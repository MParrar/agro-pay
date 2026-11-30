import { Router } from 'express';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma.js';
import { hashPassword, verifyPassword } from '../lib/password.js';

const router = Router();

// Constant-time comparison (hashing equalizes buffer lengths)
function safeEqual(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a)).digest();
  const hashB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Bootstrap: while there is no active admin in the DB, the ADMIN_USERNAME /
 * ADMIN_PASSWORD env credentials create (or restore) that admin on login.
 * Netlify never runs the seed, so this is how production gets its first user.
 */
async function bootstrapAdmin(username, password) {
  const { ADMIN_USERNAME, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_USERNAME || !ADMIN_PASSWORD) return;
  // Username ignores case, like the citext lookup in /login
  const sameUser = safeEqual(String(username).trim().toLowerCase(), ADMIN_USERNAME.toLowerCase());
  if (!sameUser || !safeEqual(password, ADMIN_PASSWORD)) return;
  if ((await prisma.user.count({ where: { role: 'ADMIN', active: true } })) > 0) return;

  const passwordHash = await hashPassword(password);
  await prisma.user.upsert({
    where: { username: ADMIN_USERNAME },
    update: { passwordHash, role: 'ADMIN', active: true },
    create: { username: ADMIN_USERNAME, passwordHash, role: 'ADMIN' },
  });
}

export function publicUser(user) {
  return { id: user.id, username: user.username, role: user.role };
}

router.post('/login', async (req, res) => {
  const { username, password } = req.body ?? {};

  if (!username || !password) {
    return res.status(400).json({ error: 'Ingrese usuario y contraseña.' });
  }

  await bootstrapAdmin(username, password);

  // username is citext, so the lookup ignores case
  const user = await prisma.user.findUnique({ where: { username: String(username).trim() } });
  const valid = user && user.active && (await verifyPassword(password, user.passwordHash));

  if (!valid) {
    return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
  }

  const token = jwt.sign({ sub: String(user.id), role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '12h',
  });

  res.json({ token, user: publicUser(user) });
});

export default router;
