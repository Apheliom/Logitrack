import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useSocket } from '../context/SocketContext';
import { LiveFleetMap } from '../components/Map/LiveFleetMap';
import { Badge } from '../components/UI/Badge';
import { MetricCard } from '../components/UI/MetricCard';
import { PageHero } from '../components/UI/PageHero';
import {
  Package, Truck, CheckCircle2, Clock, Play, Square,
  RefreshCw, ArrowUpRight, ArrowRight, Search, Filter, ShoppingBag,
  AlertTriangle, ShieldAlert, MessageSquare, MapPin, X, Upload, CheckCircle
} from 'lucide-react';

export const AdminDashboard = () => {
  const [orders,  setOrders]  = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [activeRoute, setActiveRoute] = useState(null);
  const [simRunning, setSimRunning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [mapFilterDriver, setMapFilterDriver] = useState('ALL');
  const [mapSearch, setMapSearch] = useState('');
  const [disputeAlerts, setDisputeAlerts] = useState([]);
  const [selectedDisputeTrail, setSelectedDisputeTrail] = useState(null);
  const [tipsModalOrder, setTipsModalOrder] = useState(null);
  const [tipsList, setTipsList] = useState([]);
  const [loadingTips, setLoadingTips] = useState(false);
  const [resolveModalAlert, setResolveModalAlert] = useState(null);
  const [resolveProofImage, setResolveProofImage] = useState('');
  const [resolveNotes, setResolveNotes] = useState('');
  const [resolvingDispute, setResolvingDispute] = useState(false);
  const [resolveError, setResolveError] = useState(null);
  const { socket } = useSocket();

  const loadAll = async () => {
    try {
      setLoading(true);
      const [oRes, dRes, rRes, sRes] = await Promise.all([
        api.get('/orders'),
        api.get('/drivers'),
        api.get('/routes/active'),
        api.get('/routes/simulator/status'),
      ]);
      if (oRes.success) {
        setOrders(oRes.orders || []);
        // Extraer órdenes en disputa para mantener las alarmas rojas activas
        const disputed = (oRes.orders || []).filter(o => o.is_disputed);
        setDisputeAlerts(disputed.map(d => ({
          order_id: d.id,
          tracking_number: d.tracking_number,
          client_name: d.client_name,
          client_phone: d.client_phone,
          driver_id: d.assigned_driver_id,
          driver_name: d.driver_name || 'Conductor Asignado',
          driver_phone: d.driver_phone,
          driver_lat: d.dispute_lat ? Number(d.dispute_lat) : (d.dest_lat ? Number(d.dest_lat) : null),
          driver_lng: d.dispute_lng ? Number(d.dispute_lng) : (d.dest_lng ? Number(d.dest_lng) : null),
          reason: d.dispute_reason,
          disputed_at: d.disputed_at,
          dispute_trail: d.dispute_trail,
          driver_return_ack: d.driver_return_ack,
          driver_arrived_warehouse_at: d.driver_arrived_warehouse_at,
          dispute_status: d.dispute_status
        })));
      }
      if (dRes.success) setDrivers(dRes.drivers || []);
      if (rRes.success && rRes.routes.length) setActiveRoute(rRes.routes[0]);
      if (sRes.success) setSimRunning(sRes.simulator.isRunning);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    loadAll();
    if (socket) {
      socket.on('order:created',  o => setOrders(p => [o, ...p]));
      socket.on('order:updated',  o => setOrders(p => p.map(x => x.id === o.id ? { ...x, ...o } : x)));
      socket.on('route:generated', ({ route }) => setActiveRoute(route));
      socket.on('telemetry:driver_location', (data) => {
        setDrivers(prev => prev.map(d =>
          d.id === data.driver_id
            ? { ...d, current_lat: data.lat, current_lng: data.lng, status: data.status || d.status }
            : d
        ));
      });
      socket.on('driver:status_updated', (data) => {
        if (!data?.driver_id) return;
        setDrivers(prev => prev.map(d =>
          d.id === data.driver_id
            ? { ...d, status: data.status, is_available: data.is_available }
            : d
        ));
      });
      socket.on('alert:delivery_dispute', (alertData) => {
        setDisputeAlerts(prev => [alertData, ...prev.filter(a => a.order_id !== alertData.order_id)]);
      });
      socket.on('driver:return_acknowledged', (ackData) => {
        setDisputeAlerts(prev => prev.map(a =>
          a.order_id === ackData.order_id ? { ...a, driver_return_ack: true, acknowledged_at: ackData.acknowledged_at } : a
        ));
      });
      socket.on('dispute:driver_at_warehouse', (whData) => {
        setDisputeAlerts(prev => prev.map(a =>
          a.order_id === whData.order_id
            ? { ...a, driver_return_ack: true, driver_arrived_warehouse_at: whData.arrived_at, dispute_status: 'DRIVER_AT_WAREHOUSE' }
            : a
        ));
      });
      socket.on('dispute:resolved', (resData) => {
        setDisputeAlerts(prev => prev.filter(a => a.order_id !== resData.order_id));
      });
      socket.on('dispute:tip_received', (tipData) => {
        setTipsList(prev => [tipData, ...prev]);
      });
    }
    return () => {
      if (socket) {
        socket.off('order:created');
        socket.off('order:updated');
        socket.off('route:generated');
        socket.off('telemetry:driver_location');
        socket.off('driver:status_updated');
        socket.off('alert:delivery_dispute');
        socket.off('driver:return_acknowledged');
        socket.off('dispute:driver_at_warehouse');
        socket.off('dispute:resolved');
        socket.off('dispute:tip_received');
      }
    };
  }, [socket]);

  const toggleSim = async () => {
    const r = await api.post('/routes/simulator/toggle', { action: simRunning ? 'stop' : 'start' });
    if (r.success) setSimRunning(r.simulator.isRunning);
  };

  const handleOpenTips = async (orderId, trackingNumber) => {
    try {
      setLoadingTips(true);
      setTipsModalOrder({ orderId, trackingNumber });
      const res = await api.get(`/orders/${orderId}/dispute-tips`);
      if (res.success) {
        setTipsList(res.tips || []);
      }
    } catch (_) {
      setTipsList([]);
    } finally {
      setLoadingTips(false);
    }
  };

  const handleShowTrail = async (alt) => {
    // Asegurar que el filtro del mapa muestre la orden en disputa
    setFilterStatus('ALL');
    setMapFilterDriver('ALL');
    setMapSearch(alt.tracking_number);

    let trail = alt.dispute_trail;
    if (typeof trail === 'string') {
      try {
        trail = JSON.parse(trail);
      } catch {
        trail = null;
      }
    }

    if (Array.isArray(trail) && trail.length > 0) {
      setSelectedDisputeTrail(trail);
    } else if (alt.driver_id) {
      try {
        const histRes = await api.get(`/drivers/${alt.driver_id}/history`);
        if (histRes.success && histRes.history && histRes.history.length > 0) {
          setSelectedDisputeTrail(histRes.history);
        } else {
          // Generar rastro demostrativo Almacén -> Posición del Chofer para auditoría visual
          const fallbackTrail = [
            { lat: 10.0305, lng: -69.2635, recorded_at: alt.disputed_at },
            { lat: alt.driver_lat || 10.0345, lng: alt.driver_lng || -69.2612, recorded_at: alt.disputed_at }
          ];
          setSelectedDisputeTrail(fallbackTrail);
        }
      } catch (_) {
        if (alt.driver_lat && alt.driver_lng) {
          setSelectedDisputeTrail([{ lat: alt.driver_lat, lng: alt.driver_lng }]);
        }
      }
    } else if (alt.driver_lat && alt.driver_lng) {
      setSelectedDisputeTrail([{ lat: alt.driver_lat, lng: alt.driver_lng }]);
    }

    // Desplazar la vista al mapa
    const mapEl = document.getElementById('fleet-map-container');
    if (mapEl) {
      mapEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const metrics = {
    total:     orders.length,
    pending:   orders.filter(o => o.status === 'PENDING').length,
    transit:   orders.filter(o => o.status === 'IN_TRANSIT').length,
    delivered: orders.filter(o => o.status === 'DELIVERED').length,
  };

  const filtered = orders.filter(o => filterStatus === 'ALL' || o.status === filterStatus);

  // Filtros dinámicos para el mapa (por estado, chofer y búsqueda de producto/cliente)
  const mapFilteredOrders = useMemo(() => {
    return orders.filter(o => {
      // Filtro por estado
      if (filterStatus !== 'ALL' && o.status !== filterStatus) return false;
      // Filtro por chofer asignado
      if (mapFilterDriver === 'UNASSIGNED') {
        if (o.assigned_driver_id) return false;
      } else if (mapFilterDriver !== 'ALL') {
        if (o.assigned_driver_id !== mapFilterDriver) return false;
      }
      // Filtro por producto, cliente, guía o dirección
      if (mapSearch.trim()) {
        const q = mapSearch.toLowerCase();
        const matchesClient = o.client_name?.toLowerCase().includes(q);
        const matchesTracking = o.tracking_number?.toLowerCase().includes(q);
        const matchesAddress = o.delivery_address?.toLowerCase().includes(q);
        const matchesProduct = Array.isArray(o.order_items) && o.order_items.some(it =>
          (it.name && it.name.toLowerCase().includes(q)) || (it.category && it.category.toLowerCase().includes(q))
        );
        if (!matchesClient && !matchesTracking && !matchesAddress && !matchesProduct) return false;
      }
      return true;
    });
  }, [orders, filterStatus, mapFilterDriver, mapSearch]);

  const mapFilteredDrivers = useMemo(() => {
    if (mapFilterDriver === 'UNASSIGNED') return [];
    if (mapFilterDriver === 'ALL') return drivers;
    return drivers.filter(d => d.id === mapFilterDriver);
  }, [drivers, mapFilterDriver]);

  return (
    <div className="max-w-screen-xl mx-auto px-5 py-6 space-y-6">

      {/* Alertas Críticas de Entrega Disputada / Falsificación de Firma */}
      {disputeAlerts.map((alt, idx) => (
        <div key={idx} className="bg-rose-50 border-2 border-rose-400 p-4 sm:p-5 rounded-3xl flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm animate-pulse">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-rose-600 text-white rounded-2xl shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-rose-800 uppercase tracking-wider">¡Alerta Crítica: Entrega Disputada por Cliente!</span>
                <span className="text-[10px] font-mono font-bold bg-rose-200 text-rose-900 px-2.5 py-0.5 rounded-full">{alt.tracking_number}</span>
                {alt.driver_arrived_warehouse_at || alt.dispute_status === 'DRIVER_AT_WAREHOUSE' ? (
                  <span className="text-[10px] font-bold bg-emerald-600 text-white px-2.5 py-0.5 rounded-full">
                    ¡Conductor ya llegó al Almacén Central!
                  </span>
                ) : alt.driver_return_ack ? (
                  <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded-full">
                    Conductor confirmó: En retorno a Almacén Central
                  </span>
                ) : (
                  <span className="text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 px-2 py-0.5 rounded-full">
                    Aviso cada 5s activo: Esperando acuse de chofer
                  </span>
                )}
              </div>
              <p className="text-xs text-rose-900 mt-1 font-medium leading-relaxed">
                El cliente <strong className="font-bold">{alt.client_name}</strong> ({alt.client_phone}) declara formalmente <strong>NO HABER RECIBIDO</strong> el pedido y no reconocer la firma registrada.
              </p>
              <div className="text-[11px] text-rose-700 font-medium mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>Chofer Asignado: <strong>{alt.driver_name}</strong> ({alt.driver_phone || 'Sin teléfono'})</span>
                <span>•</span>
                <span>Coordenadas Congeladas: <strong>{alt.driver_lat?.toFixed(4)}, {alt.driver_lng?.toFixed(4)}</strong></span>
                {selectedDisputeTrail && (
                  <>
                    <span>•</span>
                    <span className="text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                      Rastro forense proyectado en mapa ({selectedDisputeTrail.length} puntos)
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-end md:self-center shrink-0">
            <button
              onClick={() => handleShowTrail(alt)}
              className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition shadow-xs flex items-center gap-1.5"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Ver Trayectoria Forense</span>
            </button>
            <button
              onClick={() => handleOpenTips(alt.order_id, alt.tracking_number)}
              className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition shadow-xs flex items-center gap-1.5"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Aportes Flota</span>
            </button>
            <button
              onClick={() => {
                setResolveModalAlert(alt);
                setResolveProofImage('');
                setResolveNotes('');
                setResolveError(null);
              }}
              className="px-3.5 py-2 bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition shadow-xs"
            >
              Resolver Caso
            </button>
          </div>
        </div>
      ))}

      {/* Page header */}
      <PageHero
        icon={Package}
        eyebrow="Despacho"
        title="Centro de Despacho"
        subtitle="Monitoreo de flota en vivo, asignación de entregas y optimización de rutas 2-opt."
        actions={
          <>
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>GPS Activo</span>
            </div>
            <button
              onClick={loadAll}
              className="p-2.5 rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 text-slate-200 transition"
              title="Recargar"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.75} />
            </button>
          </>
        }
      />

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <MetricCard title="Total Órdenes" value={metrics.total} icon={Package} variant="default" subtitle="En base de datos" />
        <MetricCard title="Pendientes" value={metrics.pending} icon={Clock} variant="amber" subtitle="En cola de despacho" />
        <MetricCard title="En Tránsito" value={metrics.transit} icon={Truck} variant="sky" subtitle="Repartidores en ruta" />
        <MetricCard title="Entregadas" value={metrics.delivered} icon={CheckCircle2} variant="emerald" subtitle="Confirmadas con firma" />
      </div>

      {/* Map + Route optimizer */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Map */}
        <div className="lg:col-span-2 space-y-3" id="fleet-map-container">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Mapa de Flota en Tiempo Real</span>
            </h2>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-500 bg-white px-2.5 py-1 rounded-full border border-slate-200 shadow-2xs">
                {mapFilteredOrders.length} Paradas · {mapFilteredDrivers.length} Conductores
              </span>
            </div>
          </div>

          {/* Barra de Filtros Interactiva (Pedidos, Choferes, Productos) */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-3 shadow-2xs grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {/* Buscador de Producto / Cliente / Guía */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filtrar por producto, cliente o guía..."
                value={mapSearch}
                onChange={(e) => setMapSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            {/* Selector de Conductor */}
            <div className="relative">
              <select
                value={mapFilterDriver}
                onChange={(e) => setMapFilterDriver(e.target.value)}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="ALL">Todos los Choferes ({drivers.length})</option>
                {drivers.map(d => (
                  <option key={d.id} value={d.id}>{d.full_name} ({d.vehicle_type})</option>
                ))}
                <option value="UNASSIGNED">Sin Conductor Asignado</option>
              </select>
            </div>

            {/* Selector de Estado de Pedido */}
            <div className="relative">
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="ALL">Todos los Estados</option>
                <option value="PENDING">Pendientes de Despacho</option>
                <option value="IN_TRANSIT">En Tránsito / Ruta</option>
                <option value="DELIVERED">Entregados</option>
              </select>
            </div>
          </div>

          <LiveFleetMap
            orders={mapFilteredOrders}
            drivers={mapFilteredDrivers}
            activeRoute={filterStatus === 'PENDING' || filterStatus === 'DELIVERED' ? null : activeRoute}
            disputeTrail={selectedDisputeTrail}
            center={[10.0305, -69.2635]}
            zoom={13}
          />
        </div>

        {/* Right column */}
        <div className="space-y-4">

          {/* Quick Fleet & Driver Management Card */}
          <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-orange-50 text-orange-600">
                  <Truck className="w-4 h-4" strokeWidth={2.2} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Control de Flota</h3>
                  <p className="text-[11px] text-slate-500">Rutas 2-opt calculadas en tiempo real</p>
                </div>
              </div>
              <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Auto-Ruta
              </span>
            </div>

            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 text-xs text-slate-600 space-y-1">
              <div className="flex justify-between">
                <span>Almacén Central:</span>
                <span className="font-semibold text-slate-900">Cabudare Centro</span>
              </div>
              <div className="flex justify-between">
                <span>Algoritmo Activo:</span>
                <span className="font-semibold text-orange-700">Heurística 2-Opt Automática</span>
              </div>
            </div>

            <Link
              to="/admin/drivers"
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 font-bold text-xs rounded-xl transition shadow-xs"
            >
              <span>Ver Rendimiento y Modificar Choferes</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Drivers status */}
          <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center justify-between">
              <span>Estado de Conductores</span>
              <span className="text-[11px] font-normal text-slate-500">({drivers.filter(d => d.status !== 'OFFLINE' && d.status !== 'OFF_DUTY').length} activos)</span>
            </h3>
            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
              {drivers.map(d => (
                <div key={d.id} className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 hover:bg-slate-100/60 transition-colors">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">{d.full_name}</div>
                    <div className="text-[11px] text-slate-500">{d.vehicle_type} · {d.license_plate}</div>
                  </div>
                  <span className={`shrink-0 text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                    d.status === 'ON_DELIVERY'
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : d.status === 'OFFLINE' || d.status === 'OFF_DUTY'
                        ? 'bg-slate-100 text-slate-600 border-slate-300'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}>
                    {d.status === 'ON_DELIVERY'
                      ? 'En ruta'
                      : d.status === 'OFFLINE' || d.status === 'OFF_DUTY'
                        ? 'No operativo'
                        : 'Disponible'}
                  </span>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>

      {/* Orders table */}
      <div className="bg-white border border-slate-200 rounded-3xl shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/90 bg-slate-50/70 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-slate-500" />
            <h3 className="text-sm font-bold text-slate-900">Listado de Órdenes y Envíos</h3>
          </div>
          {/* Filter tabs */}
          <div className="flex items-center gap-1 bg-white border border-slate-200 p-1 rounded-xl text-xs shadow-2xs">
            {['ALL', 'PENDING', 'IN_TRANSIT', 'DELIVERED'].map(s => (
              <button
                key={s}
                onClick={() => setFilterStatus(s)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                  filterStatus === s
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {s === 'ALL' ? 'Todos' : s === 'IN_TRANSIT' ? 'En Tránsito' : s === 'DELIVERED' ? 'Entregados' : 'Pendientes'}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-6 py-3.5">Guía / Tracking</th>
                <th className="px-6 py-3.5">Cliente</th>
                <th className="px-6 py-3.5 hidden md:table-cell">Dirección de Destino</th>
                <th className="px-6 py-3.5">Prioridad</th>
                <th className="px-6 py-3.5 hidden sm:table-cell">Repartidor</th>
                <th className="px-6 py-3.5">Estado</th>
                <th className="px-6 py-3.5 text-right">Rastreo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="px-6 py-12 text-center text-sm text-slate-400">No hay órdenes para este filtro.</td></tr>
              ) : filtered.map(o => (
                <tr key={o.id} className="hover:bg-orange-50/30 transition-colors">
                  <td className="px-6 py-4 font-mono text-xs font-bold text-orange-600">{o.tracking_number}</td>
                  <td className="px-6 py-4 font-medium text-slate-900">{o.client_name}</td>
                  <td className="px-6 py-4 text-slate-500 text-xs hidden md:table-cell max-w-[220px] truncate">{o.delivery_address}</td>
                  <td className="px-6 py-4"><Badge variant={o.priority} /></td>
                  <td className="px-6 py-4 text-xs font-medium text-slate-700 hidden sm:table-cell">{o.driver_name || <span className="text-slate-400 italic">Sin asignar</span>}</td>
                  <td className="px-6 py-4"><Badge variant={o.status} /></td>
                  <td className="px-6 py-4 text-right">
                    <a href={`/track/${o.tracking_number}`} target="_blank" rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-orange-600 hover:text-orange-700 hover:underline"
                    >
                      <span>Ver</span>
                      <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2.2} />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Resolución de Disputa */}
      {resolveModalAlert && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative space-y-4 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setResolveModalAlert(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-700 p-1.5 rounded-full hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-orange-600">
                Resolución de Disputa · {resolveModalAlert.tracking_number}
              </span>
              <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                Gestionar caso de {resolveModalAlert.client_name}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {resolveModalAlert.driver_arrived_warehouse_at || resolveModalAlert.dispute_status === 'DRIVER_AT_WAREHOUSE'
                  ? 'El conductor ya se encuentra en el Almacén Central. Habla con él y elige cómo cerrar el caso.'
                  : 'El conductor aún no registra llegada al Almacén Central.'}
              </p>
            </div>

            {resolveError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {resolveError}
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700">Notas de resolución / conversación con el conductor</label>
              <textarea
                rows={2}
                value={resolveNotes}
                onChange={(e) => setResolveNotes(e.target.value)}
                placeholder="Ej: Conductor presentó foto de entrega firmada en recepción / Se acordó reenvío..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs outline-none focus:border-orange-500 resize-none"
              />
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="text-xs font-bold text-slate-900">1. ¿Tiene pruebas de que el paquete sí fue entregado?</div>
              <label className="cursor-pointer flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-orange-300 bg-orange-50/70 hover:bg-orange-100/70 text-orange-700 text-xs font-bold">
                <Upload className="w-4 h-4" />
                <span>{resolveProofImage ? 'Cambiar foto/evidencia adjunta' : 'Subir foto o comprobante de entrega'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = (ev) => {
                      const img = new Image();
                      img.onload = () => {
                        const maxW = 900;
                        const scale = Math.min(1, maxW / img.width);
                        const c = document.createElement('canvas');
                        c.width = Math.round(img.width * scale);
                        c.height = Math.round(img.height * scale);
                        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                        setResolveProofImage(c.toDataURL('image/jpeg', 0.82));
                      };
                      img.src = ev.target.result;
                    };
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
              {resolveProofImage && (
                <img src={resolveProofImage} alt="Evidencia" className="w-full h-36 object-cover rounded-xl border border-slate-200" />
              )}
              <button
                type="button"
                disabled={resolvingDispute || !resolveProofImage}
                onClick={async () => {
                  setResolvingDispute(true);
                  setResolveError(null);
                  try {
                    const res = await api.post(`/orders/${resolveModalAlert.order_id}/dispute/resolve`, {
                      resolution_type: 'PROOF_VERIFIED',
                      proof_image: resolveProofImage,
                      notes: resolveNotes
                    });
                    if (res.success) {
                      setDisputeAlerts(prev => prev.filter(a => a.order_id !== resolveModalAlert.order_id));
                      setSelectedDisputeTrail(null);
                      setResolveModalAlert(null);
                      loadAll();
                    }
                  } catch (err) {
                    setResolveError(err.message || 'Error al resolver con pruebas.');
                  } finally {
                    setResolvingDispute(false);
                  }
                }}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2"
              >
                <CheckCircle className="w-4 h-4" />
                <span>Subir Pruebas, Eliminar 1★ y Cerrar Caso</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={resolvingDispute}
                onClick={async () => {
                  setResolvingDispute(true);
                  setResolveError(null);
                  try {
                    const res = await api.post(`/orders/${resolveModalAlert.order_id}/dispute/resolve`, {
                      resolution_type: 'OFFER_CLIENT_CHOICE',
                      notes: resolveNotes
                    });
                    if (res.success) {
                      setDisputeAlerts(prev => prev.filter(a => a.order_id !== resolveModalAlert.order_id));
                      setSelectedDisputeTrail(null);
                      setResolveModalAlert(null);
                      loadAll();
                    }
                  } catch (err) {
                    setResolveError(err.message || 'Error al habilitar elección del cliente.');
                  } finally {
                    setResolvingDispute(false);
                  }
                }}
                className="py-2.5 px-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
              >
                Atendido · Dar Opción al Cliente (Reenvío / Reembolso)
              </button>

              <button
                type="button"
                disabled={resolvingDispute}
                onClick={async () => {
                  setResolvingDispute(true);
                  setResolveError(null);
                  try {
                    const res = await api.post(`/orders/${resolveModalAlert.order_id}/dispute/resolve`, {
                      resolution_type: 'AUTO_REFUND',
                      notes: resolveNotes || 'Reembolso aprobado por incumplimiento / plazo 24h.'
                    });
                    if (res.success) {
                      setDisputeAlerts(prev => prev.filter(a => a.order_id !== resolveModalAlert.order_id));
                      setSelectedDisputeTrail(null);
                      setResolveModalAlert(null);
                      loadAll();
                    }
                  } catch (err) {
                    setResolveError(err.message || 'Error al aplicar reembolso.');
                  } finally {
                    setResolvingDispute(false);
                  }
                }}
                className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                Reembolso Directo (Plazo 24h)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Aportes de la Flota para Órdenes en Disputa */}
      {tipsModalOrder && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative animate-in zoom-in-95 duration-150 max-h-[85vh] flex flex-col">
            <button
              onClick={() => setTipsModalOrder(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-700 p-1.5 rounded-full hover:bg-slate-100 transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 bg-amber-50 text-amber-600 rounded-2xl">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Aportes de Información de Flota
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  Guía: {tipsModalOrder.trackingNumber}
                </p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1 text-xs">
              {loadingTips ? (
                <div className="py-8 text-center text-slate-400">
                  <div className="w-5 h-5 border-2 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                  <span>Cargando aportes de conductores...</span>
                </div>
              ) : tipsList.length === 0 ? (
                <div className="py-8 text-center text-slate-400 space-y-1">
                  <MessageSquare className="w-7 h-7 mx-auto text-slate-300 mb-1" />
                  <p className="font-semibold text-slate-700">Sin aportes de flota todavía</p>
                  <p className="text-[11px] max-w-xs mx-auto">
                    Los compañeros conductores tienen habilitada la alarma para aportar datos si vieron el vehículo o la entrega.
                  </p>
                </div>
              ) : (
                tipsList.map((tip) => (
                  <div key={tip.id} className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                        <span>{tip.driver_name || 'Conductor de Flota'}</span>
                      </span>
                      <span className="text-slate-400">
                        {new Date(tip.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-slate-700 leading-relaxed font-medium">
                      "{tip.tip_text}"
                    </p>
                  </div>
                ))
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setTipsModalOrder(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-xs"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
