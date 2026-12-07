import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../lib/httpError.js';
import { parseId, parseDate, parseNonNegativeNumber } from '../lib/validate.js';

const router = Router();
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;
const TYPES = ['FULL_DAY', 'HALF_DAY', 'OVERTIME', 'PIECE'];
const include = { worker: { include: { group: true } } };

// GET /api/work-days?from=ISO&to=ISO&workerId=N  (all optional; to is exclusive)
router.get('/', async (req, res) => {
  const where = {};
  if (req.query.workerId) where.workerId = parseId(req.query.workerId, 'Trabajador');
  if (req.query.from || req.query.to) {
    where.createdAt = {};
    if (req.query.from) where.createdAt.gte = parseDate(req.query.from, 'Desde');
    if (req.query.to) where.createdAt.lt = parseDate(req.query.to, 'Hasta');
  }

  res.json(await prisma.workDay.findMany({ where, include, orderBy: { createdAt: 'desc' } }));
});

// Overtime: total = hourlyRate * hours (computed here). Other types: total is typed by the user.
async function parseWorkDayInput(body) {
  const workerId = parseId(body.workerId, 'Trabajador');
  if (!TYPES.includes(body.type)) throw new HttpError(400, 'Tipo de trabajo inválido.');
  const type = body.type;

  let data;
  if (type === 'OVERTIME') {
    const hourlyRate = parseNonNegativeNumber(body.hourlyRate, 'Valor hora');
    const hours = parseNonNegativeNumber(body.hours, 'Cantidad de horas');
    if (hourlyRate === 0 || hours === 0) {
      throw new HttpError(400, 'Debe ingresar el valor hora y la cantidad de horas.');
    }
    data = { workerId, type, hourlyRate, hours, total: Math.round(hourlyRate * hours * 100) / 100 };
  } else {
    const total = parseNonNegativeNumber(body.total, 'Total');
    if (total === 0) throw new HttpError(400, 'Debe ingresar el total.');
    data = { workerId, type, hourlyRate: null, hours: null, total };
  }

  const createdAt = body.createdAt ? parseDate(body.createdAt, 'Fecha') : undefined;
  if (createdAt && createdAt.getTime() > Date.now() + MAX_CLOCK_SKEW_MS) {
    throw new HttpError(400, 'No se pueden registrar jornadas en fechas futuras.');
  }

  const worker = await prisma.worker.findUnique({ where: { id: workerId } });
  if (!worker) throw new HttpError(400, 'El trabajador seleccionado no existe.');

  return { data, createdAt };
}

router.post('/', async (req, res) => {
  const { data, createdAt } = await parseWorkDayInput(req.body ?? {});
  const workDay = await prisma.workDay.create({
    data: { ...data, createdAt: createdAt ?? new Date() },
    include,
  });
  res.status(201).json(workDay);
});

router.put('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const existing = await prisma.workDay.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, 'Jornada no encontrada.');

  const { data, createdAt } = await parseWorkDayInput(req.body ?? {});
  const workDay = await prisma.workDay.update({
    where: { id },
    data: { ...data, ...(createdAt ? { createdAt } : {}) },
    include,
  });
  res.json(workDay);
});

router.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const existing = await prisma.workDay.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, 'Jornada no encontrada.');

  await prisma.workDay.delete({ where: { id } });
  res.status(204).end();
});

export default router;
