import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { LogiTrackLogo } from './Brand/LogiTrackLogo';
import { NotificationMenu } from './Notifications/NotificationMenu';
import { LogOut, Radio, Package, Navigation, LayoutDashboard, ShoppingBag, BarChart3, ClipboardList, Truck } from 'lucide-react';

export const Navbar = () => {
  const { user, logout } = useAuth();
  const { isConnected } = useSocket();
  const location = useLocation();

  if (!user) return null;

  const isActive = (path) => location.pathname === path;

  const NavLink = ({ to, icon: Icon, label, compact = false }) => (
    <Link
      to={to}
      className={`flex items-center gap-1.5 ${compact ? 'px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0' : 'gap-2 px-3 py-1.5 text-sm'} rounded-lg font-medium transition-all ${
        isActive(to)
          ? 'bg-blue-50 text-blue-700 shadow-xs'
          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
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
          <NavLink to="/admin/products" icon={ShoppingBag} label="Productos" compact={compact} />
          <NavLink to="/admin/drivers" icon={Truck} label="Conductores" compact={compact} />
          <NavLink to="/admin/analytics" icon={BarChart3} label={compact ? 'Estadísticas' : 'Estadísticas & Bitácora'} compact={compact} />
        </>
      )}

      {user.role === 'DRIVER' && (
        <NavLink to="/driver" icon={Navigation} label="Terminal de Rutas" compact={compact} />
      )}

      {user.role === 'CLIENT' && (
        <>
          <NavLink to="/store" icon={ShoppingBag} label="Catálogo Express" compact={compact} />
          <NavLink to="/client/my-orders" icon={ClipboardList} label="Mis Compras" compact={compact} />
        </>
      )}
    </>
  );

  return (
    <header className="bg-white/95 backdrop-blur-md border-b border-slate-200 sticky top-0 z-30 shadow-2xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-4">

        {/* Brand Logo */}
        <Link
          to={user.role === 'ADMIN' ? '/admin' : user.role === 'DRIVER' ? '/driver' : '/store'}
          className="hover:opacity-95 transition-opacity shrink-0"
        >
          <LogiTrackLogo size="md" variant="full" />
        </Link>

        {/* Navigation escritorio segregada por rol */}
        <nav className="hidden md:flex items-center gap-1 bg-slate-50/80 p-1 border border-slate-200/80 rounded-xl">
          {renderRoleLinks(false)}
        </nav>

        {/* Right side status and profile */}
        <div className="flex items-center gap-3">

          {/* Centro de Notificaciones en Vivo */}
          <NotificationMenu />

          {/* User profile */}
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
              {user.full_name?.charAt(0) || 'U'}
            </div>
            <div className="hidden lg:block text-left">
              <div className="text-xs font-semibold text-slate-800 leading-tight truncate max-w-[240px]">
                {user.full_name}
              </div>
              <div className="text-[10px] text-slate-500 font-medium">
                {user.role === 'ADMIN' ? 'Despacho Central' : user.role === 'DRIVER' ? 'Operador de Ruta' : 'Cliente'}
              </div>
            </div>

            <button
              onClick={logout}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors ml-1"
              title="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.8} />
            </button>
          </div>
        </div>

      </div>

      {/* Barra de módulos para teléfono (< 768px) */}
      <nav className="md:hidden border-t border-slate-100 bg-slate-50/90 px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto">
        {renderRoleLinks(true)}
      </nav>
    </header>
  );
};
