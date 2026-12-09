import React, { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LogiTrackLogo } from '../components/Brand/LogiTrackLogo';
import { Mail, Lock, ArrowRight, Zap, Shield, Navigation, UserCheck } from 'lucide-react';

export const LoginPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectPath = searchParams.get('redirect');
  const checkoutFlag = searchParams.get('checkout');
  const safeRedirect = redirectPath && redirectPath.startsWith('/')
    ? `${redirectPath}${checkoutFlag === '1' ? '?checkout=1' : ''}`
    : null;
  const registerLink = redirectPath
    ? `/register?redirect=${encodeURIComponent(redirectPath)}${checkoutFlag === '1' ? '&checkout=1' : ''}`
    : '/register';

  const doLogin = async (e, demoEmail, demoPass) => {
    if (e) e.preventDefault();
    const resolvedEmail = demoEmail || email;
    const resolvedPass = demoPass || password;
    setError('');
    setLoading(true);
    try {
      const user = await login(resolvedEmail, resolvedPass);
      if (safeRedirect) {
        navigate(safeRedirect, { replace: true });
      } else if (user.role === 'ADMIN') {
        navigate('/admin');
      } else if (user.role === 'DRIVER') {
        navigate('/driver');
      } else {
        navigate('/store');
      }
    } catch (err) {
      setError(err.message || 'Credenciales incorrectas.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = (demoEmail, demoPass) => doLogin(null, demoEmail, demoPass);

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-[#FFFBF7]">
      {/* Panel Izquierdo: Identidad Naranja Express */}
      <div
        className="bg-gradient-to-br from-orange-600 via-orange-500 to-amber-600 text-white p-7 sm:p-12 lg:p-14 flex flex-col justify-between relative overflow-hidden"
        style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,0.16) 1px, transparent 1px), linear-gradient(135deg, #ea580c 0%, #f97316 52%, #d97706 100%)', backgroundSize: '22px 22px, 100% 100%' }}
      >
        <div className="relative z-10">
          <LogiTrackLogo size="lg" variant="full" dark={true} className="bg-slate-950/85 backdrop-blur-xs px-3.5 py-2 rounded-2xl inline-flex border border-white/15 shadow-md" />
        </div>

        <div className="relative z-10 my-8 lg:my-10 space-y-5 max-w-md">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-950/25 border border-white/25 text-[11px] sm:text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
            <span>Red Operativa Cabudare · En Línea</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight tracking-tight">
            Despacho ágil, rastreo exacto y entrega verificada.
          </h1>
          <p className="text-xs sm:text-sm text-orange-50/90 leading-relaxed">
            Control integral de flota en tiempo real, recálculo de rutas por calles y prueba digital de entrega con geocerca.
          </p>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 pt-1">
            <div className="bg-slate-950/20 border border-white/20 rounded-2xl p-3 sm:p-3.5">
              <div className="text-lg sm:text-2xl font-extrabold tabular-nums">99.2%</div>
              <div className="text-[10px] sm:text-[11px] text-orange-100">SLA Entregas</div>
            </div>
            <div className="bg-slate-950/20 border border-white/20 rounded-2xl p-3 sm:p-3.5">
              <div className="text-lg sm:text-2xl font-extrabold tabular-nums">&lt;18m</div>
              <div className="text-[10px] sm:text-[11px] text-orange-100">Tiempo Medio</div>
            </div>
            <div className="bg-slate-950/20 border border-white/20 rounded-2xl p-3 sm:p-3.5">
              <div className="text-lg sm:text-2xl font-extrabold tabular-nums">100m</div>
              <div className="text-[10px] sm:text-[11px] text-orange-100">Geocerca POD</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-[11px] text-orange-100/90 flex items-center justify-between border-t border-white/20 pt-4">
          <span>LogiTrack Express · Telemetría & Despacho</span>
          <Link to="/store" className="font-bold text-white hover:underline">
            Ir a Tienda Express
          </Link>
        </div>
      </div>

      {/* Panel Derecho: Formulario Limpio */}
      <div className="flex items-center justify-center p-5 sm:p-10 lg:p-12">
        <div className="w-full max-w-md bg-white border border-orange-100/90 rounded-3xl p-6 sm:p-9 shadow-elevated space-y-6">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-orange-600">
              Acceso al Portal
            </span>
            <h2 className="mt-1 text-2xl font-extrabold text-slate-900 tracking-tight">
              Iniciar Sesión
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Ingresa tus credenciales o prueba un rol demostrativo.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={doLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Correo Electrónico
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="email"
                  required
                  placeholder="admin@logitrack.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/25 focus:border-orange-500 transition font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/25 focus:border-orange-500 transition font-medium"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-bold text-sm rounded-xl transition shadow-sm"
            >
              <span>{loading ? 'Validando credenciales...' : 'Ingresar al Sistema'}</span>
              {!loading && <ArrowRight className="w-4 h-4" strokeWidth={2} />}
            </button>
          </form>

          {/* Quick Demo Access Buttons */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-center">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Acceso Rápido por Rol
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => handleQuickLogin('admin@logitrack.com', 'Password123!')}
                disabled={loading}
                className="p-2.5 sm:p-3 bg-orange-50 border border-orange-200 hover:bg-orange-100 rounded-2xl text-left transition disabled:opacity-50"
              >
                <div className="flex items-center gap-1.5 mb-0.5">
                  <Shield className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                  <span className="text-xs font-bold text-orange-900">Admin</span>
                </div>
                <span className="text-[10px] text-orange-700 block leading-tight">Despacho</span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickLogin('driver1@logitrack.com', 'Password123!')}
                disabled={loading}
                className="p-2.5 sm:p-3 bg-emerald-50/80 border border-emerald-200 hover:bg-emerald-100/80 rounded-2xl text-left transition disabled:opacity-50"
              >
                <div className="flex items-center gap-1.5 mb-0.5">
                  <Navigation className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="text-xs font-bold text-emerald-900 truncate">Chofer 1</span>
                </div>
                <span className="text-[10px] text-emerald-700 block leading-tight">Ruta GPS</span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickLogin('driver2@logitrack.com', 'Password123!')}
                disabled={loading}
                className="p-2.5 sm:p-3 bg-amber-50/80 border border-amber-200 hover:bg-amber-100/80 rounded-2xl text-left transition disabled:opacity-50"
              >
                <div className="flex items-center gap-1.5 mb-0.5">
                  <Navigation className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="text-xs font-bold text-amber-900 truncate">Chofer 2</span>
                </div>
                <span className="text-[10px] text-amber-700 block leading-tight">Reenvíos</span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickLogin('cliente@logitrack.com', 'Password123!')}
                disabled={loading}
                className="p-2.5 sm:p-3 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-2xl text-left transition disabled:opacity-50"
              >
                <div className="flex items-center gap-1.5 mb-0.5">
                  <UserCheck className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                  <span className="text-xs font-bold text-slate-900">Cliente</span>
                </div>
                <span className="text-[10px] text-slate-600 block leading-tight">Tienda</span>
              </button>
            </div>
          </div>

          <p className="text-center text-xs text-slate-500">
            ¿Deseas una nueva cuenta?{' '}
            <Link to={registerLink} className="font-bold text-orange-600 hover:text-orange-700 hover:underline">
              Crear cuenta de cliente
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

