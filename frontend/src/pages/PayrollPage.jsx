import { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { api, getErrorMessage } from '../api/client.js';
import { addDays, fromInputDate, startOfWeek, toInputDate } from '../lib/dates.js';
import { formatDate, formatMoney, formatNumber } from '../lib/format.js';
import Payslip from '../components/Payslip.jsx';
import { matchesWorker } from '../lib/search.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 31; // matches the API limit

const TABS = [
  { id: 'workers', label: 'Frutas' },
  { id: 'groups', label: 'Grupos' },
  { id: 'gardens', label: 'Huertos' },
  { id: 'workDays', label: 'Jornadas' },
];

function sumRows(rows) {
  return rows.reduce(
    (t, r) => ({
      totalKg: t.totalKg + r.totalKg,
      totalBoxes: t.totalBoxes + r.totalBoxes,
      totalNetKg: t.totalNetKg + r.totalNetKg,
      totalPaid: t.totalPaid + r.totalPaid,
    }),
    { totalKg: 0, totalBoxes: 0, totalNetKg: 0, totalPaid: 0 }
  );
}

// On screen it scrolls inside itself with a sticky header; printed it shows every row
function TotalsTable({ rows, firstColumn, extraColumn, printed = false }) {
  const th = `${printed ? '' : 'sticky top-0'} bg-gray-50 px-4 py-2`;
  const totals = sumRows(rows);
  return (
    <section className="card overflow-hidden p-0">
      <div className={printed ? '' : 'max-h-96 overflow-auto overscroll-contain'}>
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-left text-xs uppercase text-gray-500">
            <tr>
              <th className={th}>{firstColumn}</th>
              {extraColumn && <th className={th}>{extraColumn.label}</th>}
              <th className={`${th} text-right`}>Kg Bruto</th>
              <th className={`${th} text-right`}>Cajas</th>
              <th className={`${th} text-right`}>Kg Neto</th>
              <th className={`${th} text-right`}>Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((row) => (
              <tr key={row.key}>
                <td className="px-4 py-2 font-medium">{row.name}</td>
                {extraColumn && <td className="px-4 py-2 text-gray-600">{extraColumn.render(row)}</td>}
                <td className="px-4 py-2 text-right">{formatNumber(row.totalKg)}</td>
                <td className="px-4 py-2 text-right">{row.totalBoxes}</td>
                <td className="px-4 py-2 text-right">{formatNumber(row.totalNetKg)}</td>
                <td className="px-4 py-2 text-right font-semibold">{formatMoney(row.totalPaid)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-gray-300 font-semibold">
            <tr>
              <td className="px-4 py-2" colSpan={extraColumn ? 2 : 1}>Total</td>
              <td className="px-4 py-2 text-right">{formatNumber(totals.totalKg)}</td>
              <td className="px-4 py-2 text-right">{totals.totalBoxes}</td>
              <td className="px-4 py-2 text-right">{formatNumber(totals.totalNetKg)}</td>
              <td className="px-4 py-2 text-right">{formatMoney(totals.totalPaid)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

// The worker with only one fruit's entries and totals recalculated; null if none
function onlyFruit(worker, fruitTypeId) {
  const entries = worker.entries.filter((e) => e.fruitTypeId === fruitTypeId);
  if (entries.length === 0) return null;
  const sum = (field) => entries.reduce((t, e) => t + e[field], 0);
  return { ...worker, entries, totalKg: sum('kg'), totalBoxes: sum('boxes'), totalNetKg: sum('netKg'), totalPaid: sum('totalPaid') };
}

// Jornadas per worker: amount paid for each work type (count or hours underneath)
function WorkDaysTable({ rows, printed = false }) {
  const th = `${printed ? '' : 'sticky top-0'} bg-gray-50 px-4 py-2`;
  const sum = (field) => rows.reduce((t, r) => t + r[field], 0);
  const cell = (amount, detail) =>
    amount > 0 ? (
      <>
        <span className="block">{formatMoney(amount)}</span>
        <span className="block text-xs text-gray-500">{detail}</span>
      </>
    ) : (
      <span className="text-gray-300">—</span>
    );
  const days = (n) => `${n} ${n === 1 ? 'día' : 'días'}`;
  return (
    <section className="card overflow-hidden p-0">
      <div className={printed ? '' : 'max-h-96 overflow-auto overscroll-contain'}>
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-left text-xs uppercase text-gray-500">
            <tr>
              <th className={th}>Trabajador</th>
              <th className={th}>Grupo</th>
              <th className={`${th} text-right`}>Día completo</th>
              <th className={`${th} text-right`}>Medio día</th>
              <th className={`${th} text-right`}>Horas extras</th>
              <th className={`${th} text-right`}>Trato</th>
              <th className={`${th} text-right`}>Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((row) => (
              <tr key={row.workerId}>
                <td className="px-4 py-2 font-medium">{row.name}</td>
                <td className="px-4 py-2 text-gray-600">{row.groupName}</td>
                <td className="px-4 py-2 text-right">{cell(row.fullDayTotal, days(row.fullDayCount))}</td>
                <td className="px-4 py-2 text-right">{cell(row.halfDayTotal, days(row.halfDayCount))}</td>
                <td className="px-4 py-2 text-right">{cell(row.overtimeTotal, `${formatNumber(row.overtimeHours)} h`)}</td>
                <td className="px-4 py-2 text-right">{cell(row.pieceTotal, days(row.pieceCount))}</td>
                <td className="px-4 py-2 text-right font-semibold">{formatMoney(row.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-gray-300 font-semibold">
            <tr>
              <td className="px-4 py-2" colSpan={2}>Total</td>
              <td className="px-4 py-2 text-right">{formatMoney(sum('fullDayTotal'))}</td>
              <td className="px-4 py-2 text-right">{formatMoney(sum('halfDayTotal'))}</td>
              <td className="px-4 py-2 text-right">{formatMoney(sum('overtimeTotal'))}</td>
              <td className="px-4 py-2 text-right">{formatMoney(sum('pieceTotal'))}</td>
              <td className="px-4 py-2 text-right">{formatMoney(sum('total'))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

export default function PayrollPage() {
  const [from, setFrom] = useState(() => toInputDate(startOfWeek()));
  const [to, setTo] = useState(() => toInputDate(addDays(startOfWeek(), 6)));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [onePerPage, setOnePerPage] = useState(false);
  const [tab, setTab] = useState('workers');
  const [workerQuery, setWorkerQuery] = useState('');
  // Frutas tab: 'all' or a fruitTypeId
  const [fruitFilter, setFruitFilter] = useState('all');
  // Which fruit's payslips to print ('all' = every fruit)
  const [printFruitId, setPrintFruitId] = useState('all');
  // Whether payslips include jornadas
  const [printWorkDays, setPrintWorkDays] = useState(true);
  // What window.print() puts on paper: every payslip, or the current tab's table
  const [printMode, setPrintMode] = useState('payslips');
  // Which group's payslips to print ('all' = every worker)
  const [printGroupId, setPrintGroupId] = useState('all');

  const rangeStart = fromInputDate(from);
  const rangeEnd = addDays(fromInputDate(to), 1); // exclusive
  const rangeDays = Math.round((rangeEnd - rangeStart) / DAY_MS);
  const rangeError =
    rangeDays < 1 ? '“Hasta” debe ser igual o posterior a “Desde”.'
    : rangeDays > MAX_RANGE_DAYS ? `El rango no puede superar ${MAX_RANGE_DAYS} días.`
    : '';

  useEffect(() => {
    if (rangeError) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    api
      .get('/payroll/weekly', {
        params: { start: fromInputDate(from).toISOString(), end: addDays(fromInputDate(to), 1).toISOString() },
      })
      .then(({ data }) => !cancelled && setData(data))
      .catch((err) => !cancelled && setError(getErrorMessage(err, 'No se pudo cargar la planilla.')))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [from, to, rangeError]);

  // Moves the whole range by its own length (a week by default)
  function shiftRange(direction) {
    const days = rangeDays * direction;
    setFrom(toInputDate(addDays(rangeStart, days)));
    setTo(toInputDate(addDays(rangeEnd, days - 1)));
  }

  function showCurrentWeek() {
    setFrom(toInputDate(startOfWeek()));
    setTo(toInputDate(addDays(startOfWeek(), 6)));
  }

  const hasData = Boolean(data && (data.workers.length > 0 || data.workDays.length > 0));
  const filteredWorkers = hasData ? data.workers.filter((w) => matchesWorker(workerQuery, w)) : [];
  const filteredWorkDays = hasData ? data.workDays.filter((w) => matchesWorker(workerQuery, w)) : [];
  const isSearchTab = tab === 'workers' || tab === 'workDays';

  // Fruits harvested in the range, for the Frutas tab dropdown
  const fruits = useMemo(() => {
    if (!data) return [];
    const byId = new Map();
    for (const w of data.workers) for (const e of w.entries) byId.set(e.fruitTypeId, e.fruitTypeName);
    return [...byId].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [data]);
  // Falls back to "all" if the chosen fruit has no entries in the current range
  const selectedFruit = fruits.find((f) => String(f.id) === fruitFilter) ?? null;

  // Worker totals counting only the selected fruit's entries
  const fruitWorkerRows = !selectedFruit
    ? filteredWorkers
    : filteredWorkers.map((w) => onlyFruit(w, selectedFruit.id)).filter(Boolean);

  const tabTables = hasData && {
    workers: {
      firstColumn: 'Trabajador',
      extraColumn: { label: 'Grupo', render: (r) => r.groupName },
      rows: fruitWorkerRows.map((w) => ({ ...w, key: w.workerId })),
    },
    groups: {
      firstColumn: 'Grupo',
      extraColumn: { label: 'Trab.', render: (r) => r.workerCount },
      rows: data.byGroup.map((g) => ({ ...g, key: g.groupId })),
    },
    gardens: {
      firstColumn: 'Huerto',
      rows: data.byGarden.map((g) => ({ ...g, key: g.gardenId })),
    },
    workDays: { rows: filteredWorkDays },
  };
  const currentTable = tabTables && tabTables[tab];

  // Falls back to "all" if the chosen fruit has no entries in the current range
  const printFruit = fruits.find((f) => String(f.id) === printFruitId) ?? null;

  // One payslip per worker with harvest entries (of the chosen fruit, if any)
  // and/or jornadas (when included) in the range.
  const allPayslipWorkers = useMemo(() => {
    if (!data) return [];
    const harvest = printFruit ? data.workers.map((w) => onlyFruit(w, printFruit.id)).filter(Boolean) : data.workers;
    const byId = new Map(harvest.map((w) => [w.workerId, { ...w, workDays: null }]));
    if (printWorkDays) {
      for (const wd of data.workDays) {
        const existing = byId.get(wd.workerId);
        if (existing) existing.workDays = wd;
        else byId.set(wd.workerId, { ...wd, totalKg: 0, totalBoxes: 0, totalNetKg: 0, totalPaid: 0, entries: [], workDays: wd });
      }
    }
    return [...byId.values()].sort(
      (a, b) => a.groupName.localeCompare(b.groupName, 'es') || a.name.localeCompare(b.name, 'es')
    );
  }, [data, printFruit, printWorkDays]);

  // Groups for the print dropdown, counting every worker that gets a payslip
  const payslipGroups = useMemo(() => {
    const groups = new Map();
    for (const w of allPayslipWorkers) {
      const g = groups.get(w.groupId) ?? { groupId: w.groupId, name: w.groupName, workerCount: 0 };
      g.workerCount += 1;
      groups.set(w.groupId, g);
    }
    return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [allPayslipWorkers]);

  // Fall back to "all" if the selected group has no records in the current range
  const printGroup = payslipGroups.find((g) => String(g.groupId) === printGroupId) ?? null;
  const payslipWorkers = printGroup ? allPayslipWorkers.filter((w) => w.groupId === printGroup.groupId) : allPayslipWorkers;

  // Render the chosen print layout before the print dialog takes its snapshot
  function print(mode) {
    flushSync(() => setPrintMode(mode));
    window.print();
  }

  return (
    <div className="space-y-4">
      <div className="space-y-4 print:hidden">
        <h1 className="text-xl font-bold">Planilla</h1>

        <div className="card space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="range-from">Desde</label>
              <input
                id="range-from"
                type="date"
                className="input"
                value={from}
                onChange={(e) => e.target.value && setFrom(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="range-to">Hasta</label>
              <input
                id="range-to"
                type="date"
                className="input"
                value={to}
                min={from}
                onChange={(e) => e.target.value && setTo(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button className="btn-secondary px-3 py-1.5" onClick={() => shiftRange(-1)} disabled={Boolean(rangeError)}>‹ Anterior</button>
            <button className="text-sm font-medium text-brand-700 underline" onClick={showCurrentWeek}>
              Esta semana
            </button>
            <button className="btn-secondary px-3 py-1.5" onClick={() => shiftRange(1)} disabled={Boolean(rangeError)}>Siguiente ›</button>
          </div>

          {rangeError ? (
            <p className="alert-error">{rangeError}</p>
          ) : (
            <p className="text-center text-sm text-gray-600">
              {rangeDays} {rangeDays === 1 ? 'día' : 'días'}: {formatDate(rangeStart)} — {formatDate(addDays(rangeEnd, -1))}
            </p>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-brand-700"
                  checked={onePerPage}
                  onChange={(e) => setOnePerPage(e.target.checked)}
                />
                Una liquidación por página
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-brand-700"
                  checked={printWorkDays}
                  onChange={(e) => setPrintWorkDays(e.target.checked)}
                />
                Incluir jornadas
              </label>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="flex items-center gap-2 text-sm">
                <span className="shrink-0">Fruta</span>
                <select
                  className="input"
                  value={printFruit ? printFruitId : 'all'}
                  onChange={(e) => setPrintFruitId(e.target.value)}
                  disabled={!hasData}
                >
                  <option value="all">Todas</option>
                  {fruits.map((f) => (
                    <option key={f.id} value={String(f.id)}>{f.name}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm">
                <span className="shrink-0">Grupo</span>
                <select
                  className="input"
                  value={printGroup ? printGroupId : 'all'}
                  onChange={(e) => setPrintGroupId(e.target.value)}
                  disabled={!hasData}
                >
                  <option value="all">Todos</option>
                  {payslipGroups.map((g) => (
                    <option key={g.groupId} value={String(g.groupId)}>
                      {g.name} ({g.workerCount})
                    </option>
                  ))}
                </select>
              </label>
              <button className="btn-primary shrink-0" onClick={() => print('payslips')} disabled={payslipWorkers.length === 0}>
                🖨 Imprimir liquidaciones
              </button>
            </div>
          </div>
        </div>

        {error && <p className="alert-error">{error}</p>}
        {loading && <p className="text-center text-sm text-gray-500">Cargando…</p>}

        {!loading && data && !hasData && (
          <p className="card text-center text-sm text-gray-500">No hay registros en este período.</p>
        )}

        {!loading && hasData && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="card">
                <p className="text-xs uppercase text-gray-500">Total período</p>
                <p className="text-2xl font-bold text-brand-800">{formatMoney(data.grandTotal.totalPaid)}</p>
                {data.workDayTotal.count > 0 && (
                  <p className="text-xs text-gray-500">+ {formatMoney(data.workDayTotal.total)} en jornadas</p>
                )}
              </div>
              <div className="card">
                <p className="text-xs uppercase text-gray-500">Trabajadores</p>
                <p className="text-2xl font-bold">{data.workers.length}</p>
                <p className="text-xs text-gray-500">{formatNumber(data.grandTotal.totalNetKg)} kg neto</p>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                <div className="inline-flex gap-1 rounded-lg bg-gray-200 p-1">
                  {TABS.map((t) => {
                    const count = { workers: data.workers, groups: data.byGroup, gardens: data.byGarden, workDays: data.workDays }[t.id].length;
                    return (
                      <button
                        key={t.id}
                        onClick={() => setTab(t.id)}
                        className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${
                          tab === t.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'
                        }`}
                      >
                        {t.label} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
                {tab === 'workers' && (
                  <select
                    className="input py-1.5"
                    aria-label="Fruta"
                    value={selectedFruit ? fruitFilter : 'all'}
                    onChange={(e) => setFruitFilter(e.target.value)}
                  >
                    <option value="all">Todas las frutas</option>
                    {fruits.map((f) => (
                      <option key={f.id} value={String(f.id)}>{f.name}</option>
                    ))}
                  </select>
                )}
                <button
                  className="btn-secondary shrink-0 px-3 py-1.5"
                  onClick={() => print('table')}
                  disabled={currentTable.rows.length === 0}
                >
                  🖨 Imprimir tabla
                </button>
              </div>
            </div>

            {isSearchTab && (
              <input
                type="search"
                className="input"
                placeholder="Buscar trabajador por nombre, RUT o grupo…"
                aria-label="Buscar trabajador"
                autoComplete="off"
                value={workerQuery}
                onChange={(e) => setWorkerQuery(e.target.value)}
              />
            )}
            {isSearchTab && workerQuery && currentTable.rows.length === 0 ? (
              <p className="card text-center text-sm text-gray-500">
                Ningún trabajador coincide con “{workerQuery}”.
              </p>
            ) : currentTable.rows.length === 0 ? (
              <p className="card text-center text-sm text-gray-500">
                {tab === 'workDays' ? 'No hay jornadas en este período.' : 'No hay entregas en este período.'}
              </p>
            ) : tab === 'workDays' ? (
              <WorkDaysTable {...currentTable} />
            ) : (
              <TotalsTable {...currentTable} />
            )}
          </>
        )}
      </div>

      {/* Current tab's table: only rendered on paper */}
      {hasData && printMode === 'table' && (
        <div className="hidden space-y-3 print:block">
          <div>
            <h1 className="text-lg font-bold">Planilla — {TABS.find((t) => t.id === tab).label}</h1>
            <p className="text-sm">
              Período del {formatDate(rangeStart)} al {formatDate(addDays(rangeEnd, -1))}
              {tab === 'workers' && selectedFruit && ` · Fruta: ${selectedFruit.name}`}
              {isSearchTab && workerQuery && ` · Búsqueda: “${workerQuery}”`}
            </p>
          </div>
          {tab === 'workDays' ? <WorkDaysTable {...currentTable} printed /> : <TotalsTable {...currentTable} printed />}
        </div>
      )}

      {/* Payslips: only rendered on paper */}
      {hasData && printMode === 'payslips' && (
        <div className="hidden print:block">
          {payslipWorkers.map((worker, i) => (
            <Payslip
              key={worker.workerId}
              worker={worker}
              start={data.start}
              end={data.end}
              pageBreak={onePerPage && i < payslipWorkers.length - 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}
