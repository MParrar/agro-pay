import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../lib/httpError.js';
import { parseId } from '../lib/validate.js';
import { hashPassword, parsePassword } from '../lib/password.js';

// Admin-only (guarded in app.js). Never returns passwordHash.
const router = Router();

const ROLES = ['ADMIN', 'OPERATOR'];
const SELECT = { id: true, username: true, role: true, active: true, createdAt: true };

function parseUsername(value) {
  const username = typeof value === 'string' ? value.trim() : '';
  if (!username) throw new HttpError(400, 'El usuario es obligatorio.');
  if (/\s/.test(username)) throw new HttpError(400, 'El usuario no puede contener espacios.');
  return username;
}

function parseRole(value) {
  if (!ROLES.includes(value)) throw new HttpError(400, 'El rol no es válido.');
  return value;
}

async function findOr404(id) {
  const user = await prisma.user.findUnique({ where: { id }, select: SELECT });
  if (!user) throw new HttpError(404, 'Usuario no encontrado.');
  return user;
}

// username is citext, so findUnique compares case-insensitively
async function assertUsernameAvailable(username, excludeId) {
  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing && existing.id !== excludeId) {
    throw new HttpError(409, `Ya existe un usuario con el nombre "${existing.username}".`);
  }
}

async function save(operation, username) {
  try {
    return await operation();
  } catch (err) {
    if (err?.code === 'P2002') throw new HttpError(409, `Ya existe un usuario con el nombre "${username}".`);
    throw err;
  }
}

router.get('/', async (req, res) => {
  res.json(await prisma.user.findMany({ select: SELECT, orderBy: { username: 'asc' } }));
});

router.post('/', async (req, res) => {
  const body = req.body ?? {};
  const username = parseUsername(body.username);
  const role = parseRole(body.role);
  const passwordHash = await hashPassword(parsePassword(body.password));
  await assertUsernameAvailable(username);

  const user = await save(
    () => prisma.user.create({ data: { username, role, passwordHash }, select: SELECT }),
    username
  );
  res.status(201).json(user);
});

// Body: { username, role, active, password? } — password only when resetting it
router.put('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  await findOr404(id);
  const body = req.body ?? {};

  const data = {
    username: parseUsername(body.username),
    role: parseRole(body.role),
    active: body.active !== false,
  };
  if (body.password) data.passwordHash = await hashPassword(parsePassword(body.password));

  // Keeps at least one admin: the caller is always an active admin
  if (id === req.user.id && (data.role !== 'ADMIN' || !data.active)) {
    throw new HttpError(400, 'No puede quitarse el rol de administrador ni desactivar su propio usuario.');
  }

  await assertUsernameAvailable(data.username, id);
  res.json(await save(() => prisma.user.update({ where: { id }, data, select: SELECT }), data.username));
});

router.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === req.user.id) throw new HttpError(400, 'No puede eliminar su propio usuario.');
  await findOr404(id);
  await prisma.user.delete({ where: { id } });
  res.status(204).end();
});

export default router;
