import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';
import { MetricCard } from '../components/UI/MetricCard';
import {
  History,
  Search,
  RotateCw,
  Download,
  Filter,
  Boxes,
  Package,
  ShieldAlert,
  ArrowRight,
  X
} from 'lucide-react';

const MODULE_META = {
  INVENTORY: { label: 'Inventario', cls: 'bg-orange-50 text-orange-700 border-orange-200', icon: Boxes },
  ORDERS: { label: 'Pedidos & Flota', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: Package },
  SYSTEM: { label: 'Sistema & KYC', cls: 'bg-amber-50 text-amber-700 border-amber-200', icon: ShieldAlert }
};

const ACTION_LABELS = {
  OUT_SALE: 'Salida por Venta',
  IN_RESTOCK: 'Reposición Stock',
  ADJUST_IN: 'Ajuste Entrada',
  ADJUST_OUT: 'Ajuste / Merma',
  PRODUCT_CREATED: 'Alta Producto',
  PRODUCT_UPDATED: 'Edición Producto',
  PRODUCT_DELETED: 'Baja / Archivo',
  PENDING: 'Orden Pendiente',
  ASSIGNED: 'Asignada a Chofer',
  IN_TRANSIT: 'En Tránsito',
  DELIVERED: 'Entregada',
  DISPUTED: 'En Disputa',
  FAILED: 'Fallida',
  INFO: 'Notificación Info',
  WARNING: 'Advertencia',
  ALERT: 'Alerta Crítica'
};

export const AdminAuditPage = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    q: '',
    module: 'ALL',
    action: 'ALL',
    role: 'ALL',
    from: '',
    to: ''
  });

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (filters.q.trim()) params.set('q', filters.q.trim());
      if (filters.module !== 'ALL') params.set('module', filters.module);
      if (filters.action !== 'ALL') params.set('action', filters.action);
      if (filters.role !== 'ALL') params.set('role', filters.role);
      if (filters.from) params.set('from', filters.from);
      if (filters.to) params.set('to', filters.to);
      params.set('limit', '250');

      const res = await api.get(`/orders/audit/logs?${params.toString()}`);
      if (res.success) {
        setLogs(res.logs || []);
      }
    } catch (err) {
      console.error('[AdminAuditPage Error]', err);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchLogs();
    }, 220);
    return () => clearTimeout(timer);
  }, [fetchLogs]);

  const clearFilters = () => {
    setFilters({ q: '', module: 'ALL', action: 'ALL', role: 'ALL', from: '', to: '' });
  };

  const exportCsv = () => {
    if (logs.length === 0) return;
    const headers = ['Fecha', 'Modulo', 'Accion', 'Referencia', 'Entidad', 'Delta', 'StockAnterior', 'StockNuevo', 'Actor', 'Rol', 'Detalle'];
    const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = logs.map((l) => [
      new Date(l.created_at).toISOString(),
      l.module,
      l.action_type,
      l.reference_code,
      l.entity_name,
      l.quantity_delta ?? '',
      l.previous_stock ?? '',
      l.new_stock ?? '',
      l.actor_name,
      l.actor_role,
      l.details
    ].map(escape).join(','));

    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bitacora-logitrack-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const invCount = logs.filter((l) => l.module === 'INVENTORY').length;
  const ordCount = logs.filter((l) => l.module === 'ORDERS').length;
  const sysCount = logs.filter((l) => l.module === 'SYSTEM').length;

  const hasActiveFilters =
    filters.q || filters.module !== 'ALL' || filters.action !== 'ALL' || filters.role !== 'ALL' || filters.from || filters.to;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Cabecera */}
      <div className="bg-slate-950 text-white rounded-3xl p-6 sm:p-8 shadow-elevated border border-slate-800 relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-25 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(circle at 85% 20%, rgba(249,115,22,0.55), transparent 50%)'
          }}
        />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/20 border border-orange-400/30 text-orange-200 text-xs font-bold">
              <History className="w-3.5 h-3.5" />
              <span>Auditoría Forense Unificada · Trazabilidad Completa</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Bitácora General de Movimientos
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Supervisa entradas y salidas de inventario, cambios de estado de órdenes, acciones de conductores y alertas de seguridad con filtrado multidimensional.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={fetchLogs}
              className="p-2.5 bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl text-slate-200 transition"
              title="Recargar registros"
            >
              <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={exportCsv}
              disabled={logs.length === 0}
              className="flex items-center gap-2 px-4 py-2.5 bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold uppercase tracking-wider shadow-sm transition"
            >
              <Download className="w-4 h-4" />
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard title="Eventos Filtrados" value={logs.length} subtitle="Registros visibles" icon={History} color="orange" />
        <MetricCard title="Mov. Inventario" value={invCount} subtitle="Ventas, altas y ajustes" icon={Boxes} color="emerald" />
        <MetricCard title="Mov. Pedidos" value={ordCount} subtitle="Despacho y rutas" icon={Package} color="slate" />
        <MetricCard title="Eventos Sistema" value={sysCount} subtitle="KYC y notificaciones" icon={ShieldAlert} color="amber" />
      </div>

      {/* Panel de Filtros Avanzados */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Filter className="w-3.5 h-3.5 text-orange-600" />
            <span>Filtros de Bitácora</span>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Limpiar filtros</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filters.q}
              onChange={(e) => setFilters((p) => ({ ...p, q: e.target.value }))}
              placeholder="Buscar producto, tracking, usuario o nota..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-orange-500 text-xs outline-none"
            />
          </div>

          <select
            value={filters.module}
            onChange={(e) => setFilters((p) => ({ ...p, module: e.target.value }))}
            className="px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 outline-none focus:border-orange-500"
          >
            <option value="ALL">Módulo: Todos</option>
            <option value="INVENTORY">Inventario</option>
            <option value="ORDERS">Pedidos & Flota</option>
            <option value="SYSTEM">Sistema & KYC</option>
          </select>

          <select
            value={filters.action}
            onChange={(e) => setFilters((p) => ({ ...p, action: e.target.value }))}
            className="px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 outline-none focus:border-orange-500"
          >
            <option value="ALL">Acción: Todas</option>
            {Object.entries(ACTION_LABELS).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>

          <select
            value={filters.role}
            onChange={(e) => setFilters((p) => ({ ...p, role: e.target.value }))}
            className="px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 outline-none focus:border-orange-500"
          >
            <option value="ALL">Actor: Todos</option>
            <option value="ADMIN">Administrador</option>
            <option value="DRIVER">Conductor</option>
            <option value="CLIENT">Cliente</option>
            <option value="SYSTEM">Sistema</option>
          </select>

          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="date"
              value={filters.from}
              onChange={(e) => setFilters((p) => ({ ...p, from: e.target.value }))}
              title="Desde fecha"
              className="px-2 py-2 rounded-xl border border-slate-200 bg-slate-50 text-[11px] text-slate-700 outline-none focus:border-orange-500"
            />
            <input
              type="date"
              value={filters.to}
              onChange={(e) => setFilters((p) => ({ ...p, to: e.target.value }))}
              title="Hasta fecha"
              className="px-2 py-2 rounded-xl border border-slate-200 bg-slate-50 text-[11px] text-slate-700 outline-none focus:border-orange-500"
            />
          </div>
        </div>
      </div>

      {/* Listado de Registros */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-8 space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-12 bg-slate-100 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : logs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center space-y-2 text-slate-500">
          <History className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No hay movimientos registrados para esta combinación de filtros</p>
        </div>
      ) : (
        <>
          {/* Tabla Desktop */}
          <div className="hidden lg:block bg-white border border-slate-200 rounded-3xl shadow-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-3.5">Fecha y Hora</th>
                    <th className="px-4 py-3.5">Módulo</th>
                    <th className="px-4 py-3.5">Acción / Tipo</th>
                    <th className="px-4 py-3.5">Entidad & Referencia</th>
                    <th className="px-4 py-3.5">Variación Stock</th>
                    <th className="px-4 py-3.5">Responsable</th>
                    <th className="px-5 py-3.5">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {logs.map((log) => {
                    const mod = MODULE_META[log.module] || MODULE_META.SYSTEM;
                    const ModIcon = mod.icon;
                    return (
                      <tr key={`${log.module}-${log.id}`} className="hover:bg-orange-50/30 transition">
                        <td className="px-5 py-3 text-slate-500 whitespace-nowrap font-mono text-[11px]">
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${mod.cls}`}>
                            <ModIcon className="w-3 h-3" />
                            <span>{mod.label}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-800 whitespace-nowrap">
                          {ACTION_LABELS[log.action_type] || log.action_type}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 line-clamp-1 max-w-[200px]">{log.entity_name}</div>
                          <div className="text-[10px] font-mono text-slate-400">{log.reference_code}</div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {log.quantity_delta !== null && log.quantity_delta !== undefined ? (
                            <div className="flex items-center gap-1.5 font-mono text-[11px]">
                              <span
                                className={`px-2 py-0.5 rounded-md font-bold ${
                                  log.quantity_delta > 0
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : log.quantity_delta < 0
                                      ? 'bg-rose-50 text-rose-700'
                                      : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {log.quantity_delta > 0 ? `+${log.quantity_delta}` : log.quantity_delta}
                              </span>
                              <span className="text-slate-400 inline-flex items-center gap-1">
                                {log.previous_stock}
                                <ArrowRight className="w-3 h-3" />
                                <strong className="text-slate-700">{log.new_stock}</strong>
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{log.actor_name}</div>
                          <div className="text-[10px] font-bold uppercase text-orange-600">{log.actor_role}</div>
                        </td>
                        <td className="px-5 py-3 text-slate-600 max-w-xs">
                          <span className="line-clamp-2">{log.details}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Feed Móvil */}
          <div className="lg:hidden space-y-3">
            {logs.map((log) => {
              const mod = MODULE_META[log.module] || MODULE_META.SYSTEM;
              return (
                <div key={`${log.module}-${log.id}`} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-card space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${mod.cls}`}>
                      {mod.label}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      {ACTION_LABELS[log.action_type] || log.action_type} · {log.entity_name}
                    </span>
                    {log.quantity_delta !== null && log.quantity_delta !== undefined && (
                      <span className={`text-xs font-mono font-bold ${log.quantity_delta >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {log.quantity_delta > 0 ? `+${log.quantity_delta}` : log.quantity_delta}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">{log.details}</p>
                  <div className="text-[11px] text-slate-400">
                    Por <strong className="text-slate-700">{log.actor_name}</strong> ({log.actor_role}) · Ref: {log.reference_code}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
