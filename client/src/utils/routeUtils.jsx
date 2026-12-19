import React, { useState, useEffect, useMemo } from 'react';
import { Polyline } from 'react-leaflet';
import L from 'leaflet';

// Almacén Central de Despacho — Cabudare Centro, Estado Lara
export const WAREHOUSE = {
  lat: 10.0305,
  lng: -69.2635,
  label: 'Almacén Central ShopTracker — Cabudare Centro'
};

// Caché en memoria compartida para geometrías viales OSRM
const streetRouteCache = new Map();

const normalizePoint = (pt) => {
  if (!pt) return null;
  if (Array.isArray(pt) && pt.length >= 2) {
    const lat = Number(pt[0]);
    const lng = Number(pt[1]);
    return !isNaN(lat) && !isNaN(lng) && (lat !== 0 || lng !== 0) ? { lat, lng } : null;
  }
  const lat = Number(pt.lat);
  const lng = Number(pt.lng);
  return !isNaN(lat) && !isNaN(lng) && (lat !== 0 || lng !== 0) ? { lat, lng } : null;
};

export const normalizeRoutePositions = (pts) => {
  if (!Array.isArray(pts)) return [];
  return pts
    .map(normalizePoint)
    .filter(Boolean)
    .map((p) => [p.lat, p.lng]);
};

// Distancia ortodrómica en metros entre dos coordenadas
export const calculateDistanceMeters = (p1, p2) => {
  const a = normalizePoint(p1);
  const b = normalizePoint(p2);
  if (!a || !b) return 999999;
  const R = 6371e3;
  const phi1 = (a.lat * Math.PI) / 180;
  const phi2 = (b.lat * Math.PI) / 180;
  const dPhi = ((b.lat - a.lat) * Math.PI) / 180;
  const dLambda = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) * Math.sin(dLambda / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
};

// Distancia mínima en metros desde un punto actual hasta la ruta marcada
export const getMinDistanceToRouteMeters = (point, routePoints = []) => {
  const pt = normalizePoint(point);
  if (!pt || !Array.isArray(routePoints) || routePoints.length === 0) return 0;
  let minMeters = Infinity;
  for (const raw of routePoints) {
    const d = calculateDistanceMeters(pt, raw);
    if (d < minMeters) minMeters = d;
  }
  return minMeters === Infinity ? 0 : minMeters;
};

/**
 * Calcula la ruta vial más rápida (menor duración) desde un punto arbitrario hasta el destino,
 * evaluando rutas alternativas de OSRM y retornando su geometría, duración y distancia.
 */
export const fetchFastestStreetRoute = async (origin, dest, { timeoutMs = 3500 } = {}) => {
  const o = normalizePoint(origin);
  const d = normalizePoint(dest);
  if (!o || !d) return { points: [], durationSec: 0, distanceMeters: 0 };

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const url = `https://router.project-osrm.org/route/v1/driving/${o.lng},${o.lat};${d.lng},${d.lat}?overview=full&geometries=geojson&alternatives=true`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      const routes = Array.isArray(data?.routes) ? data.routes : [];
      if (routes.length > 0) {
        // Seleccionar explícitamente la ruta de menor duración estimada (más rápida)
        const fastest = [...routes].sort((a, b) => (a.duration || 0) - (b.duration || 0))[0];
        const coords = fastest?.geometry?.coordinates;
        if (Array.isArray(coords) && coords.length >= 2) {
          const path = coords.map(([lng, lat]) => ({
            lat: Number(Number(lat).toFixed(6)),
            lng: Number(Number(lng).toFixed(6))
          }));
          path[0] = { ...o };
          path[path.length - 1] = { ...d };
          return {
            points: path,
            durationSec: Math.round(fastest.duration || 0),
            distanceMeters: Math.round(fastest.distance || calculateDistanceMeters(o, d))
          };
        }
      }
    }
  } catch (_) {}

  const fallback = buildLinearWaypoints(o, d, 14);
  return {
    points: fallback,
    durationSec: 0,
    distanceMeters: calculateDistanceMeters(o, d)
  };
};

// Ajusta cualquier polilínea a pasos suaves uniformes en metros para evitar saltos visuales
export const densifyPathByMeters = (rawCoords = [], stepMeters = 55, maxSteps = 45) => {
  const pts = (rawCoords || []).map(normalizePoint).filter(Boolean);
  if (pts.length === 0) return [];
  if (pts.length === 1) return [pts[0]];

  const dense = [{ ...pts[0] }];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const segDist = calculateDistanceMeters(a, b);
    const subSteps = Math.max(1, Math.round(segDist / stepMeters));
    for (let s = 1; s <= subSteps; s++) {
      const t = s / subSteps;
      dense.push({
        lat: Number((a.lat + (b.lat - a.lat) * t).toFixed(6)),
        lng: Number((a.lng + (b.lng - a.lng) * t).toFixed(6))
      });
    }
  }

  if (dense.length <= maxSteps) return dense;
  const reduced = [dense[0]];
  const lastIdx = dense.length - 1;
  for (let i = 1; i < maxSteps - 1; i++) {
    const idx = Math.round((i / (maxSteps - 1)) * lastIdx);
    reduced.push(dense[idx]);
  }
  reduced.push(dense[lastIdx]);
  return reduced;
};

// Ajusta una coordenada candidata exactamente a la calle real más cercana (OSRM nearest)
export const fetchNearestRoadPoint = async (point, { timeoutMs = 2500 } = {}) => {
  const pt = normalizePoint(point);
  if (!pt) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const url = `https://router.project-osrm.org/nearest/v1/driving/${pt.lng},${pt.lat}?number=1`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      const loc = data?.waypoints?.[0]?.location;
      if (Array.isArray(loc) && loc.length >= 2) {
        return { lat: Number(Number(loc[1]).toFixed(6)), lng: Number(Number(loc[0]).toFixed(6)) };
      }
    }
  } catch (_) {}
  return pt;
};

// Proyecta un punto a `meters` metros en dirección `bearingDeg` (0=Norte, 90=Este)
const projectPointByBearing = (origin, bearingDeg, meters) => {
  const rad = (bearingDeg * Math.PI) / 180;
  const latRad = (origin.lat * Math.PI) / 180;
  const dLat = (meters * Math.cos(rad)) / 111320;
  const dLng = (meters * Math.sin(rad)) / (111320 * Math.cos(latRad));
  return {
    lat: Number((origin.lat + dLat).toFixed(6)),
    lng: Number((origin.lng + dLng).toFixed(6))
  };
};

/**
 * Obtiene la ruta principal (WAREHOUSE -> Destino) junto con un giro real en una intersección
 * existente del camino (usando OSRM steps/intersections con dirección legal de entrada),
 * garantizando que el desvío nunca retroceda ni salte varias manzanas.
 */
export const fetchRouteWithDetourPlan = async (origin, dest, { timeoutMs = 4000 } = {}) => {
  const o = normalizePoint(origin);
  const d = normalizePoint(dest);
  if (!o || !d) return { mainPath: [], cornerPt: null, detourSteps: [] };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const url = `https://router.project-osrm.org/route/v1/driving/${o.lng},${o.lat};${d.lng},${d.lat}?overview=full&geometries=geojson&steps=true&alternatives=true`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      const routes = Array.isArray(data?.routes) ? data.routes : [];
      const primary = routes[0];
      const coords = primary?.geometry?.coordinates;
      if (Array.isArray(coords) && coords.length >= 2) {
        const mainPath = coords.map(([lng, lat]) => ({
          lat: Number(Number(lat).toFixed(6)),
          lng: Number(Number(lng).toFixed(6))
        }));
        mainPath[0] = { ...o };
        mainPath[mainPath.length - 1] = { ...d };

        // Buscar una intersección real en el tramo medio (20% - 65%) con una calle transversal legal
        const steps = primary?.legs?.[0]?.steps || [];
        const allInters = [];
        for (const st of steps) {
          if (Array.isArray(st.intersections)) {
            for (const inter of st.intersections) {
              allInters.push(inter);
            }
          }
        }

        const startIdx = Math.max(1, Math.floor(allInters.length * 0.22));
        const endIdx = Math.min(allInters.length - 1, Math.floor(allInters.length * 0.65));

        for (let idx = startIdx; idx <= endIdx; idx++) {
          const inter = allInters[idx];
          if (!inter?.location || !Array.isArray(inter.bearings) || !Array.isArray(inter.entry)) continue;

          // Encontrar un rumbo legal distinto al de salida (out) y al de llegada (in)
          const altIndex = inter.bearings.findIndex(
            (_, bIdx) => inter.entry[bIdx] === true && bIdx !== inter.out && bIdx !== inter.in
          );
          if (altIndex === -1) continue;

          const cornerPt = {
            lat: Number(Number(inter.location[1]).toFixed(6)),
            lng: Number(Number(inter.location[0]).toFixed(6))
          };
          const altBearing = inter.bearings[altIndex];
          const offCand = projectPointByBearing(cornerPt, altBearing, 115);

          // Verificar que OSRM conduzca directo por esa calle transversal sin rodear manzanas (<= 220m)
          const check = await fetchFastestStreetRoute(cornerPt, offCand, { timeoutMs: 2200 });
          if (check.points.length >= 2 && check.distanceMeters >= 60 && check.distanceMeters <= 220) {
            const detourSteps = densifyPathByMeters(check.points, 35, 6).slice(1);
            if (detourSteps.length > 0) {
              return { mainPath, cornerPt, detourSteps };
            }
          }
        }

        // Respaldo controlado sin salto largo: girar ~110m en 3 pasos cortos desde un punto medio real
        const midPt = mainPath[Math.floor(mainPath.length * 0.38)];
        const nextPt = mainPath[Math.min(mainPath.length - 1, Math.floor(mainPath.length * 0.38) + 1)] || d;
        const dx = nextPt.lng - midPt.lng;
        const dy = nextPt.lat - midPt.lat;
        const angleRad = Math.atan2(dx, dy);
        const perpDeg = ((angleRad * 180) / Math.PI) + 90;
        const shortTurnEnd = projectPointByBearing(midPt, perpDeg, 110);
        const detourSteps = buildLinearWaypoints(midPt, shortTurnEnd, 3).slice(1);
        return { mainPath, cornerPt: midPt, detourSteps };
      }
    }
  } catch (_) {}

  const fallbackPath = buildLinearWaypoints(o, d, 18);
  const midPt = fallbackPath[Math.floor(fallbackPath.length * 0.35)];
  const shortTurnEnd = projectPointByBearing(midPt, 90, 110);
  const detourSteps = buildLinearWaypoints(midPt, shortTurnEnd, 3).slice(1);
  return { mainPath: fallbackPath, cornerPt: midPt, detourSteps };
};

export const buildLinearWaypoints = (origin, dest, stepsCount = 18) => {
  const o = normalizePoint(origin);
  const d = normalizePoint(dest);
  if (!o || !d) return [];
  const pts = [];
  for (let i = 0; i <= stepsCount; i++) {
    const t = i / stepsCount;
    pts.push({
      lat: Number((o.lat + (d.lat - o.lat) * t).toFixed(6)),
      lng: Number((o.lng + (d.lng - o.lng) * t).toFixed(6))
    });
  }
  return pts;
};

export const samplePathPoints = (rawCoords, origin, dest, targetSteps = 22) => {
  const o = normalizePoint(origin);
  const d = normalizePoint(dest);
  if (!o || !d) return [];

  if (!Array.isArray(rawCoords) || rawCoords.length <= 2) {
    return buildLinearWaypoints(o, d, 18);
  }

  const sampled = [{ lat: Number(o.lat.toFixed(6)), lng: Number(o.lng.toFixed(6)) }];
  const maxIdx = rawCoords.length - 1;
  for (let i = 1; i < targetSteps; i++) {
    const idx = Math.round((i / targetSteps) * maxIdx);
    const pt = normalizePoint(rawCoords[idx]);
    if (pt) {
      sampled.push({ lat: Number(pt.lat.toFixed(6)), lng: Number(pt.lng.toFixed(6)) });
    }
  }
  sampled.push({ lat: Number(d.lat.toFixed(6)), lng: Number(d.lng.toFixed(6)) });
  return sampled;
};

/**
 * Obtiene la geometría vial real entre 2 o más puntos usando OSRM,
 * con caché en memoria y respaldo exacto punto-a-punto si no hay respuesta.
 */
export const fetchStreetRoutePoints = async (rawPoints, { timeoutMs = 3500 } = {}) => {
  const points = (rawPoints || []).map(normalizePoint).filter(Boolean);
  if (points.length < 2) return [];

  const cacheKey = points
    .map((p, idx) =>
      idx === points.length - 1
        ? `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`
        : `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`
    )
    .join(';');

  if (streetRouteCache.has(cacheKey)) {
    const cached = streetRouteCache.get(cacheKey);
    const cloned = cached.map((p) => ({ ...p }));
    cloned[0] = { ...points[0] };
    cloned[cloned.length - 1] = { ...points[points.length - 1] };
    return cloned;
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const coordStr = points.map((p) => `${p.lng},${p.lat}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`;

    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      const coords = data?.routes?.[0]?.geometry?.coordinates;
      if (Array.isArray(coords) && coords.length >= 2) {
        const path = coords.map(([lng, lat]) => ({
          lat: Number(Number(lat).toFixed(6)),
          lng: Number(Number(lng).toFixed(6))
        }));
        path[0] = { ...points[0] };
        path[path.length - 1] = { ...points[points.length - 1] };
        streetRouteCache.set(cacheKey, path);
        return path.map((p) => ({ ...p }));
      }
    }
  } catch (_) {
    // Respaldo limpio sin ruido de consola en caída temporal de red
  }

  return points.map((p) => ({ ...p }));
};

/**
 * Construye los pasos discretos de simulación sobre calles reales (OSRM)
 * garantizando origen exacto y parada exacta en destino.
 */
export const fetchSimulationWaypoints = async (origin, dest, targetSteps = 22) => {
  const o = normalizePoint(origin);
  const d = normalizePoint(dest);
  if (!o || !d) return [];
  const streetPoints = await fetchStreetRoutePoints([o, d], { timeoutMs: 3500 });
  return samplePathPoints(streetPoints, o, d, targetSteps);
};

/**
 * Hook unificado para Driver, Admin y Cliente:
 * Si existe una ruta sincronizada (overrideRoute), la usa exactamente igual;
 * en caso contrario calcula la misma ruta vial OSRM para los puntos dados.
 */
export const useUnifiedRoute = (rawPoints = [], overrideRoute = null) => {
  const overridePositions = useMemo(
    () => normalizeRoutePositions(overrideRoute),
    [overrideRoute]
  );

  const validPoints = useMemo(
    () => (rawPoints || []).map(normalizePoint).filter(Boolean),
    [JSON.stringify(rawPoints)]
  );

  const pointsKey = useMemo(
    () =>
      validPoints
        .map((p, idx) =>
          idx === validPoints.length - 1
            ? `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`
            : `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`
        )
        .join(';'),
    [validPoints]
  );

  const [streetPositions, setStreetPositions] = useState([]);

  useEffect(() => {
    if (overridePositions.length > 1) {
      setStreetPositions(overridePositions);
      return;
    }

    if (validPoints.length < 2) {
      setStreetPositions([]);
      return;
    }

    let isMounted = true;
    // Mostrar inmediatamente enlace directo mientras resuelve geometría vial
    setStreetPositions(validPoints.map((p) => [p.lat, p.lng]));

    fetchStreetRoutePoints(validPoints).then((resolved) => {
      if (!isMounted) return;
      if (resolved && resolved.length > 1) {
        setStreetPositions(resolved.map((p) => [p.lat, p.lng]));
      }
    });

    return () => {
      isMounted = false;
    };
  }, [pointsKey, overridePositions]);

  return overridePositions.length > 1 ? overridePositions : streetPositions;
};

/**
 * Capa visual única de polilínea para DriverView, LiveFleetMap (Admin) y PublicTrackingPage (Cliente).
 */
export const UnifiedRouteLayer = ({ positions = [] }) => {
  if (!Array.isArray(positions) || positions.length < 2) return null;

  return (
    <>
      <Polyline
        positions={positions}
        pathOptions={{
          color: '#0f172a',
          weight: 7,
          opacity: 0.25,
          lineCap: 'round',
          lineJoin: 'round'
        }}
      />
      <Polyline
        positions={positions}
        pathOptions={{
          color: '#ea580c',
          weight: 4.5,
          opacity: 0.95,
          lineCap: 'round',
          lineJoin: 'round'
        }}
      />
    </>
  );
};

// Marcadores vectoriales unificados Naranja Express (Admin, Conductor y Cliente)
export const createDepotMarker = () =>
  L.divIcon({
    className: 'custom-depot-marker',
    html: `
      <div style="
        width: 38px;
        height: 38px;
        border-radius: 12px;
        background: #0f172a;
        border: 2.5px solid #ea580c;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 4px 12px rgba(15,23,42,0.28);
      ">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 21h18"/>
          <path d="M5 21V7l8-4v18"/>
          <path d="M19 21V11l-6-4"/>
          <path d="M9 9h1"/>
          <path d="M9 13h1"/>
          <path d="M9 17h1"/>
        </svg>
      </div>
    `,
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    popupAnchor: [0, -22]
  });

export const createDriverMarker = (isMoving = true) => {
  const color = isMoving ? '#10b981' : '#ea580c';
  return L.divIcon({
    className: 'custom-driver-marker',
    html: `
      <div style="position: relative; width: 42px; height: 42px; display: flex; align-items: center; justify-content: center;">
        ${isMoving ? `
          <div style="
            position: absolute;
            inset: -2px;
            border-radius: 9999px;
            background: rgba(16, 185, 129, 0.25);
            animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;
          "></div>
        ` : ''}
        <div style="
          position: relative;
          width: 36px;
          height: 36px;
          border-radius: 9999px;
          background: #ffffff;
          border: 2.5px solid ${color};
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 4px 12px rgba(15,23,42,0.18);
        ">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="1" y="3" width="15" height="13" rx="2"/>
            <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
            <circle cx="5.5" cy="18.5" r="2.5"/>
            <circle cx="18.5" cy="18.5" r="2.5"/>
          </svg>
        </div>
      </div>
    `,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
    popupAnchor: [0, -22]
  });
};

export const createStopMarker = (label = '', color = '#ea580c') =>
  L.divIcon({
    className: 'custom-stop-marker',
    html: `
      <div style="position: relative; width: 32px; height: 38px; filter: drop-shadow(0 3px 6px rgba(15,23,42,0.22));">
        <svg viewBox="0 0 32 38" width="32" height="38" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M16 0C7.163 0 0 7.163 0 16c0 10.5 16 22 16 22s16-11.5 16-22C32 7.163 24.837 0 16 0z" fill="${color}"/>
          <circle cx="16" cy="15" r="10" fill="#ffffff"/>
          ${!label ? `<circle cx="16" cy="15" r="4.5" fill="${color}"/>` : ''}
        </svg>
        ${label ? `<span style="
          position: absolute;
          top: 7px;
          left: 0;
          width: 32px;
          text-align: center;
          font-family: 'Inter', system-ui, sans-serif;
          font-size: 11px;
          font-weight: 700;
          color: ${color};
        ">${label}</span>` : ''}
      </div>
    `,
    iconSize: [32, 38],
    iconAnchor: [16, 38],
    popupAnchor: [0, -36]
  });

export const MapTelemetryBadge = ({ title = 'Telemetría GPS en Vivo', subtitle = 'Trayectoria sincronizada en tiempo real' }) => (
  <div className="absolute top-3 right-3 z-[400] bg-slate-950/90 backdrop-blur-md border border-slate-700/80 text-white shadow-lg rounded-2xl px-3.5 py-2 flex items-center gap-2.5 text-xs pointer-events-none">
    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
    <div className="leading-tight">
      <span className="font-bold text-white block">{title}</span>
      <span className="text-[10px] text-orange-200/90 font-medium">{subtitle}</span>
    </div>
  </div>
);
