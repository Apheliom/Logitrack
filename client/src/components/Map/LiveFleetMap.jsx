import React, { useMemo, useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import { useSocket } from '../../context/SocketContext';
import {
  WAREHOUSE,
  useUnifiedRoute,
  UnifiedRouteLayer,
  createDepotMarker,
  createDriverMarker,
  createStopMarker,
  MapTelemetryBadge
} from '../../utils/routeUtils';

const DriverUnifiedRouteLayer = ({ points, overrideRoute }) => {
  const positions = useUnifiedRoute(points, overrideRoute);
  return <UnifiedRouteLayer positions={positions} />;
};

// Fix Leaflet marker asset lookup
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Controlador dinámico del encuadre y zoom del mapa (evita re-centrar en cada ping para permitir paneo libre)
const MapFocusController = ({ trailCoords, routePolyline, driverPoints, orderPoints }) => {
  const map = useMap();
  const lastFitKeyRef = useRef('');

  useEffect(() => {
    if (!map) return;

    if (trailCoords && trailCoords.length > 0) {
      const key = `trail-${trailCoords.length}-${trailCoords[0]?.[0]}`;
      if (lastFitKeyRef.current !== key) {
        if (trailCoords.length === 1) {
          map.setView(trailCoords[0], 16, { animate: true });
        } else {
          map.fitBounds(L.latLngBounds(trailCoords), { padding: [50, 50], maxZoom: 16, animate: true });
        }
        lastFitKeyRef.current = key;
      }
      return;
    }

    if (routePolyline && routePolyline.length > 1) {
      const first = routePolyline[0];
      const mid = routePolyline[Math.floor(routePolyline.length / 2)];
      const last = routePolyline[routePolyline.length - 1];
      const key = `route-${routePolyline.length}-${Number(first[0]).toFixed(4)},${Number(first[1]).toFixed(4)}-${Number(mid[0]).toFixed(4)}-${Number(last[0]).toFixed(4)},${Number(last[1]).toFixed(4)}`;
      if (lastFitKeyRef.current !== key) {
        const combined = [...routePolyline, ...(driverPoints || []), ...(orderPoints || [])];
        map.fitBounds(L.latLngBounds(combined), { padding: [45, 45], maxZoom: 16, animate: true });
        lastFitKeyRef.current = key;
      }
      return;
    }

    const combined = [...(driverPoints || []), ...(orderPoints || [])];
    if (combined.length > 0) {
      const key = `pts-${driverPoints?.length || 0}-${orderPoints?.length || 0}`;
      if (lastFitKeyRef.current !== key) {
        if (combined.length === 1) {
          map.setView(combined[0], 15, { animate: true });
        } else {
          map.fitBounds(L.latLngBounds(combined), { padding: [50, 50], maxZoom: 16, animate: true });
        }
        lastFitKeyRef.current = key;
      }
    }
  }, [map, trailCoords, routePolyline, JSON.stringify(driverPoints), JSON.stringify(orderPoints)]);
  return null;
};

export const LiveFleetMap = ({
  orders = [],
  drivers = [],
  activeRoute = null,
  disputeTrail = null,
  center = [WAREHOUSE.lat, WAREHOUSE.lng],
  zoom = 13
}) => {
  const { driverLocations, driverRoutes } = useSocket();
  const depotCoords = [WAREHOUSE.lat, WAREHOUSE.lng];

  // Coordenadas procesadas para el rastro forense del conductor en disputa
  const trailCoords = useMemo(() => {
    if (!disputeTrail) return null;
    let list = disputeTrail;
    if (typeof list === 'string') {
      try {
        list = JSON.parse(list);
      } catch {
        return null;
      }
    }
    if (!Array.isArray(list) || list.length === 0) return null;
    return list
      .map(p => {
        if (Array.isArray(p)) return [Number(p[0]), Number(p[1])];
        if (p.lat && p.lng) return [Number(p.lat), Number(p.lng)];
        return null;
      })
      .filter(p => p !== null && !isNaN(p[0]) && !isNaN(p[1]));
  }, [disputeTrail]);

  // Agrupar rutas activas por conductor utilizando exactamente la misma lógica unificada que DriverView y Cliente
  const driverRouteGroups = useMemo(() => {
    const activeOrders = orders.filter(
      o => (o.status === 'IN_TRANSIT' || o.status === 'ASSIGNED') && o.dest_lat && o.dest_lng && o.assigned_driver_id
    );

    let activeGeoCoords = null;
    if (activeRoute?.route_geojson) {
      try {
        const geo = typeof activeRoute.route_geojson === 'string'
          ? JSON.parse(activeRoute.route_geojson)
          : activeRoute.route_geojson;
        const coords = geo?.geometry?.coordinates?.map(c => [c[1], c[0]]);
        if (coords && coords.length > 1) activeGeoCoords = coords;
      } catch {
        // Ignorar JSON malformado
      }
    }

    const byDriver = new Map();
    for (const o of activeOrders) {
      if (!byDriver.has(o.assigned_driver_id)) {
        byDriver.set(o.assigned_driver_id, []);
      }
      byDriver.get(o.assigned_driver_id).push(o);
    }

    // Incluir también conductores con ruta sincronizada en vivo aunque el pedido simulado figure entregado
    for (const d of drivers) {
      if (!byDriver.has(d.id) && Array.isArray(driverRoutes[d.id]?.route_path) && driverRoutes[d.id].route_path.length > 1) {
        byDriver.set(d.id, []);
      }
    }

    if (byDriver.size === 0) return [];

    const groups = [];
    for (const [dId, driverOrders] of byDriver.entries()) {
      const live = driverLocations[dId];
      const driverObj = drivers.find(d => d.id === dId);
      const dLat = live?.lat ? Number(live.lat) : (driverObj?.current_lat ? Number(driverObj.current_lat) : null);
      const dLng = live?.lng ? Number(live.lng) : (driverObj?.current_lng ? Number(driverObj.current_lng) : null);

      // Mismo origen fallback (Almacén Central) que Repartidor y Cliente si aún no hay GPS físico
      const originPoint = (dLat && dLng)
        ? { lat: dLat, lng: dLng }
        : { lat: WAREHOUSE.lat, lng: WAREHOUSE.lng };

      const points = [originPoint];
      for (const ord of driverOrders) {
        points.push({ lat: Number(ord.dest_lat), lng: Number(ord.dest_lng) });
      }

      const synced = driverRoutes[dId]?.route_path;
      const overrideRoute = (Array.isArray(synced) && synced.length > 1)
        ? synced
        : (points.length < 2 && activeRoute?.driver_id === dId ? activeGeoCoords : null);

      if (points.length > 1 || (overrideRoute && overrideRoute.length > 1)) {
        groups.push({ driverId: dId, points, overrideRoute });
      }
    }

    return groups;
  }, [activeRoute, orders, drivers, driverLocations, driverRoutes]);

  const routePolyline = useMemo(() => {
    if (driverRouteGroups.length === 0) return null;
    const allPts = [];
    for (const g of driverRouteGroups) {
      if (g.overrideRoute && g.overrideRoute.length > 1) {
        allPts.push(...g.overrideRoute.map(p => Array.isArray(p) ? p : [Number(p.lat), Number(p.lng)]));
      } else {
        allPts.push(...g.points.map(p => [p.lat, p.lng]));
      }
    }
    return allPts.length > 1 ? allPts : null;
  }, [driverRouteGroups]);

  const getStatusColor = (status) => {
    switch (status) {
      case 'DELIVERED':
        return '#16a34a'; // Verde esmeralda
      case 'IN_TRANSIT':
        return '#7c3aed'; // Violeta elegante
      case 'ASSIGNED':
        return '#0284c7'; // Azul cielo
      case 'PENDING':
        return '#ea580c'; // Naranja profesional
      default:
        return '#64748b';
    }
  };

  return (
    <div className="w-full h-[320px] sm:h-[420px] lg:h-[520px] rounded-3xl overflow-hidden border border-slate-200/90 shadow-card bg-white relative">
      {/* Banner flotante unificado Naranja Express */}
      <MapTelemetryBadge
        title="Telemetría GPS en Vivo"
        subtitle="Rutas sincronizadas con Flota y Cliente"
      />

      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom={true}
        className="w-full h-full"
      >
        {/* OpenStreetMap estándar — 100% libre, sin API key, sin marcas de agua */}
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />

        {/* Re-encuadre y zoom automático al seleccionar rastro forense o ruta */}
        <MapFocusController
          trailCoords={trailCoords}
          routePolyline={routePolyline}
          driverPoints={drivers
            .map(d => {
              const live = driverLocations[d.id];
              const lat = live?.lat ? Number(live.lat) : (d.current_lat ? Number(d.current_lat) : null);
              const lng = live?.lng ? Number(live.lng) : (d.current_lng ? Number(d.current_lng) : null);
              return (!lat || !lng) ? null : [lat, lng];
            })
            .filter(Boolean)}
          orderPoints={orders
            .filter(o => o.dest_lat && o.dest_lng && o.status !== 'DELIVERED')
            .map(o => [Number(o.dest_lat), Number(o.dest_lng)])}
        />

        {/* Depósito Central */}
        <Marker position={depotCoords} icon={createDepotMarker()}>
          <Popup>
            <div className="p-1">
              <span className="text-[10px] font-bold text-orange-600 uppercase tracking-wider block">
                Base Operativa
              </span>
              <strong className="text-slate-900 text-sm font-semibold block mt-0.5">
                Almacén Central — Cabudare Centro
              </strong>
              <p className="text-xs text-slate-600 mt-1">
                Punto central de carga, empaque y despacho de flota.
              </p>
            </div>
          </Popup>
        </Marker>

        {/* Polilínea de Ruta Unificada por Conductor (Sincronizada con Driver y Cliente) */}
        {driverRouteGroups.map((group) => (
          <DriverUnifiedRouteLayer
            key={`route-${group.driverId}`}
            points={group.points}
            overrideRoute={group.overrideRoute}
          />
        ))}

        {/* Polilínea Forense del Conductor en Disputa (Rastro Rojo con Puntos) */}
        {trailCoords && trailCoords.length > 1 && (
          <>
            <Polyline
              positions={trailCoords}
              pathOptions={{
                color: '#ef4444',
                weight: 4,
                opacity: 0.9,
                dashArray: '6, 6',
                lineCap: 'round',
                lineJoin: 'round'
              }}
            />
            {trailCoords.map((coord, tIdx) => (
              <Marker
                key={`trail-${tIdx}`}
                position={coord}
                icon={L.divIcon({
                  className: 'dispute-trail-dot',
                  html: `<div style="width:10px;height:10px;background:#ef4444;border:2px solid white;border-radius:50%;box-shadow:0 1px 4px rgba(0,0,0,0.4);"></div>`,
                  iconSize: [10, 10],
                  iconAnchor: [5, 5]
                })}
              >
                <Popup>
                  <div className="p-1 text-[11px] text-slate-800">
                    <span className="font-bold text-rose-600 block">Rastro Forense #{tIdx + 1}</span>
                    <span>Lat: {coord[0].toFixed(5)}, Lng: {coord[1].toFixed(5)}</span>
                  </div>
                </Popup>
              </Marker>
            ))}
          </>
        )}

        {/* Marcadores de Pedidos / Paradas */}
        {orders.map((order, idx) => {
          if (!order.dest_lat || !order.dest_lng) return null;
          const markerColor = getStatusColor(order.status);

          return (
            <Marker
              key={order.id || idx}
              position={[Number(order.dest_lat), Number(order.dest_lng)]}
              icon={createStopMarker(idx + 1, markerColor)}
            >
              <Popup>
                <div className="p-1 text-slate-800">
                  <div className="flex items-center justify-between gap-3 pb-1 border-b border-slate-100">
                    <span className="text-[10px] font-mono font-semibold text-orange-600">
                      {order.tracking_number}
                    </span>
                    <span
                      className="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                      style={{
                        backgroundColor: `${markerColor}15`,
                        color: markerColor
                      }}
                    >
                      {order.status}
                    </span>
                  </div>

                  <strong className="text-sm font-semibold text-slate-900 block mt-1.5">
                    {order.client_name}
                  </strong>
                  <p className="text-xs text-slate-600 mt-0.5">{order.delivery_address}</p>

                  {/* Detalle de Productos en el Pedido */}
                  {Array.isArray(order.order_items) && order.order_items.length > 0 && (
                    <div className="mt-2 pt-1.5 border-t border-slate-100 text-[11px] text-slate-600">
                      <span className="font-semibold text-slate-700 block text-[10px] uppercase tracking-wider">Productos:</span>
                      <div className="space-y-0.5 mt-0.5 max-h-20 overflow-y-auto">
                        {order.order_items.map((item, i) => (
                          <div key={i} className="flex justify-between items-center text-[10px]">
                            <span className="text-slate-800 font-medium truncate max-w-[150px]">{item.quantity || 1}x {item.name || item.id}</span>
                            {item.price && <span className="font-mono text-slate-500">${((item.price || 0) * (item.quantity || 1)).toFixed(2)}</span>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mt-2 text-[11px] text-slate-500 pt-1.5 border-t border-slate-100 flex items-center justify-between">
                    <span>Prioridad:</span>
                    <span className="font-medium text-slate-700">{order.priority}</span>
                  </div>
                  {order.driver_name && (
                    <div className="text-[10px] text-slate-500 flex items-center justify-between mt-0.5">
                      <span>Chofer:</span>
                      <span className="font-semibold text-orange-700">{order.driver_name}</span>
                    </div>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        })}

        {/* Traza de Migas de Pan Recientes de la Flota (Últimas Coordenadas del Teléfono) */}
        {drivers.map((driver) => {
          let crumbs = driver.recent_breadcrumbs;
          if (typeof crumbs === 'string') {
            try { crumbs = JSON.parse(crumbs); } catch { crumbs = []; }
          }
          if (!Array.isArray(crumbs) || crumbs.length < 2) return null;
          const polyline = crumbs
            .map(c => [Number(c.lat), Number(c.lng)])
            .filter(c => !isNaN(c[0]) && !isNaN(c[1]));

          return (
            <Polyline
              key={`crumbs-${driver.id}`}
              positions={polyline}
              pathOptions={{
                color: '#10b981',
                weight: 3,
                opacity: 0.65,
                dashArray: '4, 4'
              }}
            />
          );
        })}

        {/* Marcadores de Repartidores en Vivo */}
        {drivers.map((driver) => {
          const liveLoc = driverLocations[driver.id];
          const lat = liveLoc?.lat ? Number(liveLoc.lat) : (driver.current_lat ? Number(driver.current_lat) : null);
          const lng = liveLoc?.lng ? Number(liveLoc.lng) : (driver.current_lng ? Number(driver.current_lng) : null);

          if (!lat || !lng) return null;

          return (
            <Marker
              key={driver.id}
              position={[lat, lng]}
              icon={createDriverMarker(driver.status === 'ON_DELIVERY')}
            >
              <Popup>
                <div className="p-1 text-slate-800">
                  <div className="flex items-center gap-1.5 text-emerald-700 font-bold text-xs">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{driver.full_name}</span>
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    Vehículo: {driver.vehicle_type} (Placa: {driver.license_plate || 'S/P'})
                  </div>
                  <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
                    <span className="text-emerald-700 font-semibold flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      GPS Móvil Real
                    </span>
                    <span className="font-mono text-slate-500">{lat.toFixed(5)}, {lng.toFixed(5)}</span>
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
};
