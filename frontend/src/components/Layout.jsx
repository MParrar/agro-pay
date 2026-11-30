import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const NAV_ITEMS = [
  { to: '/', label: 'Registro', icon: '📝', end: true },
  { to: '/trabajadores', label: 'Trabajadores', icon: '👷' },
  { to: '/planilla', label: 'Planilla', icon: '💵' },
  { to: '/ajustes', label: 'Ajustes', icon: '⚙️' },
  { to: '/usuarios', label: 'Usuarios', icon: '🔑', adminOnly: true },
];

// Static class names so Tailwind keeps them in the build
const MOBILE_GRID = { 4: 'grid-cols-4', 5: 'grid-cols-5' };

export default function Layout() {
  const { logout, user, isAdmin } = useAuth();
  const navItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 bg-brand-800 pt-[env(safe-area-inset-top)] text-white shadow print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <span className="text-lg font-bold tracking-tight">🍓 Agro-Pay</span>

          <nav className="hidden gap-1 md:flex">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-1.5 text-sm font-medium ${isActive ? 'bg-white/20' : 'hover:bg-white/10'}`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-1">
            <span className="max-w-[8rem] truncate text-sm text-white/70">{user?.username}</span>
            <button onClick={logout} className="rounded-lg px-3 py-1.5 text-sm font-medium hover:bg-white/10">
              Salir
            </button>
          </div>
        </div>

        {/* Tab row under the title on mobile */}
        <nav className={`grid ${MOBILE_GRID[navItems.length]} border-t border-white/10 md:hidden`}>
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 border-b-2 py-2 text-xs font-medium ${
                  isActive ? 'border-white text-white' : 'border-transparent text-white/70'
                }`
              }
            >
              <span className="text-lg leading-none">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-4 print:max-w-none print:p-0">
        <Outlet />
      </main>

      <footer className="mx-auto max-w-5xl px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-6 text-center text-xs text-gray-400 print:hidden">
        © {new Date().getFullYear()} Agro-Pay · Creado por Matias Ignacio Parra Rivas
      </footer>
    </div>
  );
}
