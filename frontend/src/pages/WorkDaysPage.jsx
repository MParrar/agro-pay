import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, getErrorMessage } from '../api/client.js';
import { useOnline } from '../lib/connection.js';
import { addDays, entryTimestamp, fromInputDate, toInputDate } from '../lib/dates.js';
import { formatLongDate, formatMoney, formatNumber, formatTime } from '../lib/format.js';
import { useCatalog } from '../lib/useCatalog.js';
import WorkerSearch from '../components/WorkerSearch.jsx';
import { WORK_DAY_TYPES, workDayTypeLabel } from '../lib/workDays.js';

const EMPTY_VALUES = { hourlyRate: '', hours: '', total: '' };

// Chilean format: "." groups thousands and "," marks decimals ("20.000,4" = 20000.4).
// The field shows the amount grouped as it is typed; up to 2 decimals.
const pesosFormat = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });
const parsePesos = (value) => {
  const [int, dec = ''] = String(value).split(',');
  return Number(`${int.replace(/\D/g, '') || 0}.${dec.replace(/\D/g, '') || 0}`) || 0;
};
const formatPesosInput = (value) => {
  const commaAt = value.indexOf(',');
  const intDigits = (commaAt === -1 ? value : value.slice(0, commaAt)).replace(/\D/g, '');
  const int = intDigits ? pesosFormat.format(Number(intDigits)) : '';
  if (commaAt === -1) return int;
  return `${int || '0'},${value.slice(commaAt + 1).replace(/\D/g, '').slice(0, 2)}`;
};
const roundCents = (value) => Math.round(value * 100) / 100;

// Hours may have decimals: accept "1,5" or "1.5"
const parseHours = (value) => Number(value.replace(',', '.')) || 0;
const cleanHoursInput = (value) => value.replace(/[^\d.,]/g, '').replace(/^([^.,]*[.,]\d*).*$/, '$1');

export default function WorkDaysPage() {
  const { workers, loading, error: catalogError } = useCatalog();
  const [workDays, setWorkDays] = useState([]);

  const today = toInputDate(new Date());
  const [date, setDate] = useState(today);
  const [selectedWorker, setSelectedWorker] = useState(null);
  const [form, setForm] = useState({ type: 'FULL_DAY', ...EMPTY_VALUES });
  const [saving, setSaving] = useState(false);
  const online = useOnline();
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const searchRef = useRef(null);
  const typeRef = useRef(null);
  const isToday = date === today;
  const isOvertime = form.type === 'OVERTIME';

  const loadWorkDays = useCallback(async (dateValue) => {
    const from = fromInputDate(dateValue);
    const { data } = await api.get('/work-days', {
      params: { from: from.toISOString(), to: addDays(from, 1).toISOString() },
    });
    setWorkDays(data);
  }, []);

  useEffect(() => {
    loadWorkDays(date).catch((err) => setError(getErrorMessage(err, 'No se pudieron cargar las jornadas.')));
  }, [date, loadWorkDays]);

  useEffect(() => {
    if (selectedWorker) typeRef.current?.focus();
  }, [selectedWorker]);

  const total = isOvertime
    ? roundCents(parsePesos(form.hourlyRate) * parseHours(form.hours))
    : parsePesos(form.total);
  const canSave = isOvertime ? parsePesos(form.hourlyRate) > 0 && parseHours(form.hours) > 0 : total > 0;

  const dayTotal = useMemo(() => workDays.reduce((sum, w) => sum + w.total, 0), [workDays]);

  function update(field, clean = (v) => v) {
    return (e) => setForm((prev) => ({ ...prev, [field]: clean(e.target.value) }));
  }

  function selectWorker(worker) {
    setError('');
    setSuccess('');
    setSelectedWorker(worker);
  }

  function clearWorker() {
    setSelectedWorker(null);
    setForm((prev) => ({ ...prev, ...EMPTY_VALUES }));
    setTimeout(() => searchRef.current?.focus(), 0);
  }

  function handleDateChange(e) {
    const value = e.target.value;
    if (value && value <= today) setDate(value);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const { data } = await api.post('/work-days', {
        workerId: selectedWorker.id,
        type: form.type,
        ...(isOvertime
          ? { hourlyRate: parsePesos(form.hourlyRate), hours: parseHours(form.hours) }
          : { total: parsePesos(form.total) }),
        ...(isToday ? {} : { createdAt: entryTimestamp(date).toISOString() }),
      });
      setWorkDays((prev) => [data, ...prev]);
      setSuccess(`Registrado: ${data.worker.name} — ${workDayTypeLabel(data.type)} — ${formatMoney(data.total)}`);
      clearWorker();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo guardar la jornada.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(workDay) {
    if (!window.confirm(`¿Eliminar la jornada de ${workDay.worker.name} por ${formatMoney(workDay.total)}?`)) return;
    try {
      await api.delete(`/work-days/${workDay.id}`);
      setWorkDays((prev) => prev.filter((w) => w.id !== workDay.id));
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo eliminar la jornada.'));
    }
  }

  if (loading) return <p className="py-10 text-center text-gray-500">Cargando…</p>;

  const dayLabel = isToday ? 'de hoy' : `del ${formatLongDate(fromInputDate(date))}`;
  const pageError = error || catalogError;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Jornadas</h1>
        <p className="text-sm capitalize text-gray-500">{formatLongDate(fromInputDate(date))}</p>
      </div>

      {!isToday && (
        <p className="flex items-center justify-between gap-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200">
          <span>Está registrando jornadas para un día anterior.</span>
          <button className="shrink-0 font-semibold underline" onClick={() => setDate(today)}>Volver a hoy</button>
        </p>
      )}

      {workers.length === 0 && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200">
          Para registrar jornadas necesita al menos un trabajador.{' '}
          <Link to="/trabajadores" className="font-semibold underline">Ir a Trabajadores</Link>
        </p>
      )}

      {success && !selectedWorker && <p className="alert-success">{success}</p>}

      {!selectedWorker ? (
        <div className="card">
          <WorkerSearch ref={searchRef} workers={workers} onSelect={selectWorker} />
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="card space-y-4">
          <div className="flex items-start justify-between gap-3 rounded-lg bg-brand-50 p-3 ring-1 ring-brand-100">
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase text-brand-700">Trabajador</p>
              <p className="truncate text-lg font-bold">{selectedWorker.name}</p>
              <p className="text-xs text-gray-600">
                {selectedWorker.group?.name}
                {selectedWorker.rut ? ` · RUT ${selectedWorker.rut}` : ''}
              </p>
            </div>
            <button type="button" className="btn-secondary shrink-0 px-3 py-1.5" onClick={clearWorker}>
              Cambiar
            </button>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
            <div>
              <label className="label" htmlFor="type">Tipo de trabajo</label>
              <select id="type" ref={typeRef} className="input" value={form.type} onChange={update('type')} required>
                {WORK_DAY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="workday-date">Fecha</label>
              <input id="workday-date" type="date" className="input w-auto" value={date} max={today}
                onChange={handleDateChange} required />
            </div>
          </div>

          {isOvertime ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="hourlyRate">Valor hora</label>
                <input id="hourlyRate" type="text" inputMode="numeric" autoComplete="off" className="input"
                  value={form.hourlyRate} onChange={update('hourlyRate', formatPesosInput)} placeholder="0" />
              </div>
              <div>
                <label className="label" htmlFor="hours">Cantidad de horas</label>
                <input id="hours" type="text" inputMode="decimal" autoComplete="off" className="input"
                  value={form.hours} onChange={update('hours', cleanHoursInput)} placeholder="0" />
              </div>
            </div>
          ) : (
            <div>
              <label className="label" htmlFor="total">Total</label>
              <input id="total" type="text" inputMode="numeric" autoComplete="off" className="input"
                value={form.total} onChange={update('total', formatPesosInput)} placeholder="0" />
            </div>
          )}

          <div className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700">
            {isOvertime && (
              <div className="flex justify-between">
                <span>{formatMoney(parsePesos(form.hourlyRate))} × {formatNumber(parseHours(form.hours))} h</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold">
              <span>Total a pagar</span><span>{formatMoney(total)}</span>
            </div>
          </div>

          {error && <p className="alert-error">{error}</p>}

          <button type="submit" className="btn-primary w-full py-3 text-base" disabled={saving || !online || !canSave}>
            {!online ? 'Sin conexión' : saving ? 'Guardando…' : 'Guardar jornada'}
          </button>
        </form>
      )}

      {pageError && !selectedWorker && <p className="alert-error">{pageError}</p>}

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-semibold">Jornadas {dayLabel} ({workDays.length})</h2>
          <span className="shrink-0 text-sm font-semibold text-brand-800">{formatMoney(dayTotal)}</span>
        </div>

        {workDays.length === 0 ? (
          <p className="card text-center text-sm text-gray-500">No hay jornadas para este día.</p>
        ) : (
          <ul className="-m-1 max-h-96 space-y-2 overflow-y-auto overscroll-contain p-1">
            {workDays.map((w) => (
              <li key={w.id} className="card flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{w.worker.name}</p>
                  <p className="text-xs text-gray-500">
                    {formatTime(w.createdAt)} · {workDayTypeLabel(w.type)}
                  </p>
                  {w.type === 'OVERTIME' && (
                    <p className="text-xs text-gray-600">
                      {formatNumber(w.hours)} h × {formatMoney(w.hourlyRate)}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="font-bold">{formatMoney(w.total)}</span>
                  <button
                    onClick={() => handleDelete(w)}
                    disabled={!online}
                    className="btn-danger px-2.5 py-1.5"
                    aria-label={`Eliminar jornada de ${w.worker.name}`}
                  >
                    🗑
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
