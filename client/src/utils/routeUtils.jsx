import React, { useState, useEffect, useMemo } from 'react';
import { Polyline } from 'react-leaflet';

// Almacén Central de Despacho — Cabudare Centro, Estado Lara
export const WAREHOUSE = {
  lat: 10.0305,
  lng: -69.2635,
  label: 'Almacén Central LogiTrack — Cabudare Centro'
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

// Genera un giro gradual sobre calle lateral real conectada al cruce actual (sin saltos entre manzanas)
export const fetchSideStreetDetour = async (currentPoint, headingDest) => {
  const cur = normalizePoint(currentPoint);
  const dst = normalizePoint(headingDest);
  if (!cur || !dst) return [];

  const dLat = dst.lat - cur.lat;
  const dLng = dst.lng - cur.lng;
  const norm = Math.sqrt(dLat * dLat + dLng * dLng) || 0.001;
  // Vector diagonal (avance + giro lateral ~150m) hacia la primera calle transversal
  const fwdLat = dLat / norm;
  const fwdLng = dLng / norm;
  const perpLat = -dLng / norm;
  const perpLng = dLat / norm;

  const candidate = {
    lat: Number((cur.lat + (fwdLat * 0.4 + perpLat * 0.9) * 0.0015).toFixed(6)),
    lng: Number((cur.lng + (fwdLng * 0.4 + perpLng * 0.9) * 0.0015).toFixed(6))
  };

  const snappedCorner = await fetchNearestRoadPoint(candidate);
  const detourRoad = await fetchStreetRoutePoints([cur, snappedCorner], { timeoutMs: 3000 });
  const steps = densifyPathByMeters(detourRoad.length > 1 ? detourRoad : [cur, snappedCorner], 40, 8);
  return steps.slice(1);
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
          color: '#2563eb',
          weight: 4.5,
          opacity: 0.95,
          lineCap: 'round',
          lineJoin: 'round'
        }}
      />
    </>
  );
};
