import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../lib/httpError.js';
import { parseDate } from '../lib/validate.js';

const router = Router();
const MAX_RANGE_DAYS = 31;

// Monday 00:00 → next Monday 00:00, in the server's local time
function currentWeekRange() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return { start, end };
}

function emptyTotals() {
  return { totalKg: 0, totalBoxes: 0, totalNetKg: 0, totalPaid: 0, entryCount: 0 };
}

// discountPerBoxSnapshot is kilos per box: totalPaid = netKg * pricePerKg
function netKg(entry) {
  return entry.kg - entry.boxes * entry.discountPerBoxSnapshot;
}

function addToTotals(totals, entry) {
  totals.totalKg += entry.kg;
  totals.totalBoxes += entry.boxes;
  totals.totalNetKg += netKg(entry);
  totals.totalPaid += entry.totalPaid;
  totals.entryCount += 1;
}

/**
 * GET /api/payroll/weekly?start=ISO&end=ISO
 * The client sends its local week boundaries (end is exclusive) so the
 * week matches the admin's timezone. Defaults to the current week.
 */
router.get('/weekly', async (req, res) => {
  let { start, end } = currentWeekRange();
  if (req.query.start || req.query.end) {
    start = parseDate(req.query.start, 'Inicio de semana');
    end = parseDate(req.query.end, 'Fin de semana');
  }
  if (end <= start) throw new HttpError(400, 'El rango de fechas no es válido.');
  if (end - start > MAX_RANGE_DAYS * 24 * 60 * 60 * 1000) {
    throw new HttpError(400, `El rango no puede superar ${MAX_RANGE_DAYS} días.`);
  }

  const entries = await prisma.entry.findMany({
    where: { createdAt: { gte: start, lt: end } },
    include: { worker: { include: { group: true } }, fruitType: true, garden: true },
    orderBy: { createdAt: 'asc' },
  });

  const workDays = await prisma.workDay.findMany({
    where: { createdAt: { gte: start, lt: end } },
    include: { worker: { include: { group: true } } },
    orderBy: { createdAt: 'asc' },
  });

  const workers = new Map();
  const groups = new Map();
  const gardens = new Map();
  const grandTotal = emptyTotals();

  for (const entry of entries) {
    const { worker, garden } = entry;
    const group = worker.group;

    if (!workers.has(worker.id)) {
      workers.set(worker.id, {
        workerId: worker.id,
        name: worker.name,
        rut: worker.rut,
        groupId: group.id,
        groupName: group.name,
        ...emptyTotals(),
        entries: [],
      });
    }
    const workerRow = workers.get(worker.id);
    addToTotals(workerRow, entry);
    workerRow.entries.push({
      id: entry.id,
      createdAt: entry.createdAt,
      gardenName: garden.name,
      fruitTypeId: entry.fruitTypeId,
      fruitTypeName: entry.fruitType.name,
      kg: entry.kg,
      boxes: entry.boxes,
      netKg: netKg(entry),
      pricePerKgSnapshot: entry.pricePerKgSnapshot,
      discountPerBoxSnapshot: entry.discountPerBoxSnapshot,
      totalPaid: entry.totalPaid,
    });

    if (!groups.has(group.id)) {
      groups.set(group.id, { groupId: group.id, name: group.name, workerIds: new Set(), ...emptyTotals() });
    }
    const groupRow = groups.get(group.id);
    groupRow.workerIds.add(worker.id);
    addToTotals(groupRow, entry);

    if (!gardens.has(garden.id)) {
      gardens.set(garden.id, { gardenId: garden.id, name: garden.name, ...emptyTotals() });
    }
    addToTotals(gardens.get(garden.id), entry);

    addToTotals(grandTotal, entry);
  }

  // Jornadas: one row per worker with what was paid for each work type
  const workDayWorkers = new Map();
  const workDayTotal = { total: 0, count: 0 };
  for (const workDay of workDays) {
    const { worker } = workDay;
    if (!workDayWorkers.has(worker.id)) {
      workDayWorkers.set(worker.id, {
        workerId: worker.id,
        name: worker.name,
        rut: worker.rut,
        groupId: worker.group.id,
        groupName: worker.group.name,
        fullDayCount: 0,
        fullDayTotal: 0,
        halfDayCount: 0,
        halfDayTotal: 0,
        overtimeHours: 0,
        overtimeTotal: 0,
        pieceCount: 0,
        pieceTotal: 0,
        total: 0,
        items: [],
      });
    }
    const row = workDayWorkers.get(worker.id);
    if (workDay.type === 'FULL_DAY') {
      row.fullDayCount += 1;
      row.fullDayTotal += workDay.total;
    } else if (workDay.type === 'HALF_DAY') {
      row.halfDayCount += 1;
      row.halfDayTotal += workDay.total;
    } else if (workDay.type === 'OVERTIME') {
      row.overtimeHours += workDay.hours ?? 0;
      row.overtimeTotal += workDay.total;
    } else {
      row.pieceCount += 1;
      row.pieceTotal += workDay.total;
    }
    row.total += workDay.total;
    row.items.push({
      id: workDay.id,
      createdAt: workDay.createdAt,
      type: workDay.type,
      hourlyRate: workDay.hourlyRate,
      hours: workDay.hours,
      total: workDay.total,
    });
    workDayTotal.total += workDay.total;
    workDayTotal.count += 1;
  }

  const byName = (a, b) => a.name.localeCompare(b.name, 'es');
  // Workers of the same group together (groups alphabetically), then by name
  const byGroupThenName = (a, b) => a.groupName.localeCompare(b.groupName, 'es') || byName(a, b);

  res.json({
    start,
    end,
    workers: [...workers.values()].sort(byGroupThenName),
    byGroup: [...groups.values()]
      .map(({ workerIds, ...row }) => ({ ...row, workerCount: workerIds.size }))
      .sort(byName),
    byGarden: [...gardens.values()].sort(byName),
    grandTotal,
    workDays: [...workDayWorkers.values()].sort(byGroupThenName),
    workDayTotal,
  });
});

export default router;
