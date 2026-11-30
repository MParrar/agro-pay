import { useCallback, useEffect, useState } from 'react';
import { api, getErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const ROLE_LABELS = { ADMIN: 'Administrador', OPERATOR: 'Operador' };
const MIN_PASSWORD_LENGTH = 6;
const EMPTY_FORM = { username: '', password: '', role: 'OPERATOR', active: true };

export default function UsersPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isSelf = editingId === me?.id;

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/users');
      setUsers(data);
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudieron cargar los usuarios.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function resetForm() {
    setForm(EMPTY_FORM);
    setEditingId(null);
  }

  function startEdit(u) {
    setError('');
    setEditingId(u.id);
    setForm({ username: u.username, password: '', role: u.role, active: u.active });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = { username: form.username.trim(), role: form.role, active: form.active };
      if (form.password) payload.password = form.password;
      if (editingId) await api.put(`/users/${editingId}`, payload);
      else await api.post('/users', payload);
      resetForm();
      await load();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo guardar.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(u) {
    if (!window.confirm(`¿Eliminar el usuario "${u.username}"?`)) return;
    setError('');
    try {
      await api.delete(`/users/${u.id}`);
      if (editingId === u.id) resetForm();
      await load();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo eliminar.'));
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Usuarios</h1>

      <form onSubmit={handleSubmit} className="card space-y-3">
        <h2 className="font-semibold">{editingId ? 'Editar usuario' : 'Nuevo usuario'}</h2>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="user-username">Usuario</label>
            <input
              id="user-username"
              className="input"
              autoCapitalize="none"
              autoComplete="off"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="user-password">
              {editingId ? 'Nueva contraseña' : 'Contraseña'}
              {editingId && <span className="font-normal text-gray-400"> (dejar vacío para no cambiarla)</span>}
            </label>
            <input
              id="user-password"
              type="password"
              className="input"
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              placeholder={`Mínimo ${MIN_PASSWORD_LENGTH} caracteres`}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required={!editingId}
            />
          </div>
          <div>
            <label className="label" htmlFor="user-role">Rol</label>
            <select
              id="user-role"
              className="input"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              disabled={isSelf}
            >
              {Object.entries(ROLE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          {editingId && (
            <label className="flex items-center gap-2 self-end pb-2.5 text-sm font-medium text-gray-700">
              <input
                type="checkbox"
                className="h-5 w-5 rounded border-gray-300 text-brand-700"
                checked={form.active}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
                disabled={isSelf}
              />
              Activo (puede iniciar sesión)
            </label>
          )}
        </div>

        {error && <p className="alert-error">{error}</p>}

        <div className="flex gap-2">
          <button type="submit" className="btn-primary flex-1" disabled={saving}>
            {saving ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Agregar'}
          </button>
          {editingId && (
            <button type="button" className="btn-secondary" onClick={resetForm}>
              Cancelar
            </button>
          )}
        </div>
      </form>

      {loading ? (
        <p className="text-center text-sm text-gray-500">Cargando…</p>
      ) : (
        <ul className="space-y-2">
          {users.map((u) => (
            <li
              key={u.id}
              className={`card flex items-center justify-between gap-3 p-3 ${editingId === u.id ? 'ring-2 ring-brand-600' : ''}`}
            >
              <div className="min-w-0">
                <p className={`truncate font-semibold ${u.active ? '' : 'text-gray-400 line-through'}`}>
                  {u.username}
                  {u.id === me?.id && <span className="font-normal text-gray-400"> (usted)</span>}
                </p>
                <p className="text-xs text-gray-500">
                  {ROLE_LABELS[u.role]}
                  {!u.active && ' · Inactivo'}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button className="btn-secondary px-3 py-1.5" onClick={() => startEdit(u)}>Editar</button>
                {u.id !== me?.id && (
                  <button className="btn-danger px-3 py-1.5" onClick={() => handleDelete(u)}>Eliminar</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
