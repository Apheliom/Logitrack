import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { LogiTrackLogo } from './Brand/LogiTrackLogo';
import { NotificationMenu } from './Notifications/NotificationMenu';
import { LogOut, Radio, Package, Navigation, LayoutDashboard, ShoppingBag, BarChart3, ClipboardList, Truck, User, Boxes, History } from 'lucide-react';

export const Navbar = () => {
  const { user, logout } = useAuth();
  const { isConnected } = useSocket();
  const location = useLocation();

  if (!user) return null;

  const isActive = (path) => location.pathname === path;

  const NavLink = ({ to, icon: Icon, label, compact = false, expand = false }) => (
    <Link
      to={to}
      className={`flex items-center justify-center gap-1.5 ${
        compact
          ? `px-2.5 py-2 text-xs whitespace-nowrap min-h-[38px] ${expand ? 'flex-1' : 'shrink-0'}`
          : 'gap-2 px-3 py-1.5 text-xs font-semibold'
      } rounded-xl transition-all ${
        isActive(to)
          ? 'bg-orange-600 text-white shadow-xs font-bold'
          : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
      }`}
    >
      <Icon className={compact ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4 shrink-0'} strokeWidth={1.8} />
      <span>{label}</span>
    </Link>
  );

  const renderRoleLinks = (compact = false) => (
    <>
      {user.role === 'ADMIN' && (
        <>
          <NavLink to="/admin" icon={LayoutDashboard} label="Panel & Mapa" compact={compact} />
          <NavLink to="/admin/inventory" icon={Boxes} label="Inventario" compact={compact} />
          <NavLink to="/admin/drivers" icon={Truck} label="Conductores" compact={compact} />
          <NavLink to="/admin/analytics" icon={BarChart3} label="Estadísticas" compact={compact} />
          <NavLink to="/admin/audit" icon={History} label="Bitácora" compact={compact} />
        </>
      )}

      {user.role === 'DRIVER' && (
        <>
          <NavLink to="/driver" icon={Navigation} label="Terminal de Rutas" compact={compact} expand={compact} />
          <NavLink to="/profile" icon={User} label="Mi Perfil" compact={compact} expand={compact} />
        </>
      )}

      {user.role === 'CLIENT' && (
        <>
          <NavLink to="/store" icon={ShoppingBag} label="Catálogo Express" compact={compact} expand={compact} />
          <NavLink to="/client/my-orders" icon={ClipboardList} label="Mis Compras" compact={compact} expand={compact} />
          <NavLink to="/profile" icon={User} label="Mi Perfil" compact={compact} expand={compact} />
        </>
      )}

      {user.role === 'ADMIN' && (
        <NavLink to="/profile" icon={User} label="Perfil" compact={compact} />
      )}
    </>
  );

  return (
    <header className="bg-slate-950/95 backdrop-blur-md border-b border-slate-800 sticky top-0 z-30 shadow-sm text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-4">

        {/* Brand Logo */}
        <Link
          to={user.role === 'ADMIN' ? '/admin' : user.role === 'DRIVER' ? '/driver' : '/store'}
          className="hover:opacity-95 transition-opacity shrink-0"
        >
          <LogiTrackLogo size="md" variant="full" dark={true} />
        </Link>

        {/* Navigation escritorio segregada por rol */}
        <nav className="hidden md:flex items-center gap-1 bg-slate-900/90 p-1 border border-slate-800 rounded-2xl">
          {renderRoleLinks(false)}
        </nav>

        {/* Right side status and profile */}
        <div className="flex items-center gap-2.5 sm:gap-3">

          {/* Centro de Notificaciones en Vivo */}
          <NotificationMenu dark={true} />

          {/* User profile */}
          <div className="flex items-center gap-2">
            <Link
              to="/profile"
              className="flex items-center gap-2 rounded-xl px-1.5 py-1 hover:bg-slate-900 transition-colors"
              title="Abrir Mi Perfil"
            >
              <div className="w-8 h-8 rounded-full overflow-hidden bg-gradient-to-tr from-orange-600 to-amber-500 text-white flex items-center justify-center font-bold text-xs shadow-xs ring-2 ring-orange-500/20 shrink-0">
                {user.avatar_url ? (
                  <img src={user.avatar_url} alt={user.full_name} className="w-full h-full object-cover" />
                ) : (
                  user.full_name?.charAt(0) || 'U'
                )}
              </div>
              <div className="hidden lg:block text-left">
                <div className="text-xs font-semibold text-white leading-tight truncate max-w-[200px]">
                  {user.full_name}
                </div>
                <div className="text-[10px] text-orange-300 font-medium">
                  {user.role === 'ADMIN' ? 'Despacho Central' : user.role === 'DRIVER' ? 'Operador de Ruta' : 'Cliente Express'}
                </div>
              </div>
            </Link>

            <button
              onClick={logout}
              className="p-1.5 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-slate-900 transition-colors ml-0.5"
              title="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.8} />
            </button>
          </div>
        </div>

      </div>

      {/* Barra de módulos para teléfono (< 768px) */}
      <nav className="md:hidden border-t border-slate-800 bg-slate-900/95 px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto">
        {renderRoleLinks(true)}
      </nav>
    </header>
  );
};
