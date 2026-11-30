import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma.js';

// Loads the user on every request so a deactivated user, or a role change,
// takes effect immediately instead of when the token expires.
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'No autorizado. Inicie sesión.' });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Sesión expirada o inválida. Inicie sesión nuevamente.' });
  }

  // Tokens issued before multi-user login carry sub: "admin" and are rejected here
  const id = Number(payload.sub);
  const user = Number.isInteger(id)
    ? await prisma.user.findUnique({ where: { id }, select: { id: true, username: true, role: true, active: true } })
    : null;

  if (!user || !user.active) {
    return res.status(401).json({ error: 'Sesión expirada o inválida. Inicie sesión nuevamente.' });
  }

  req.user = user;
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return res.status(403).json({ error: 'No tiene permiso para realizar esta acción.' });
    }
    next();
  };
}
