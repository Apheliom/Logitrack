import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { SignaturePadModal } from '../components/Orders/SignaturePadModal';
import { KYCCaptureModal } from '../components/KYC/KYCCaptureModal';
import { PageHero } from '../components/UI/PageHero';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import {
  WAREHOUSE,
  fetchStreetRoutePoints,
  fetchFastestStreetRoute,
  fetchRouteWithDetourPlan,
  densifyPathByMeters,
  calculateDistanceMeters,
  getMinDistanceToRouteMeters,
  useUnifiedRoute,
  UnifiedRouteLayer
} from '../utils/routeUtils';
import {
  Navigation,
  Package,
  MapPin,
  CheckCircle,
  Radio,
  ExternalLink,
  Phone,
  ShieldCheck,
  RotateCw,
  RotateCcw,
  PlusCircle,
  Layers,
  Inbox,
  Play,
  Square,
  Warehouse,
  AlertTriangle,
  ShieldAlert,
  Power,
  Volume2,
  VolumeX,
  MessageSquare,
  Send,
  Compass,
  Wifi,
  X,
  Lock,
  Camera,
  FileText
} from 'lucide-react';

const warehouseIcon = L.divIcon({
  className: 'custom-warehouse-icon',
  html: `<div style="width:38px;height:38px;background:#1e293b;border:3px solid white;border-radius:8px;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 8px rgba(0,0,0,0.35);">
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>
    </svg>
  </div>`,
  iconSize: [38, 38],
  iconAnchor: [19, 38],
  popupAnchor: [0, -38]
});

const driverIcon = L.divIcon({
  className: 'custom-driver-on-route',
  html: `<div style="position:relative;width:40px;height:40px;">
    <div style="position:absolute;inset:0;background:rgba(16,185,129,0.25);border-radius:50%;animation:pulse 1.5s infinite;"></div>
    <div style="position:relative;width:40px;height:40px;background:#059669;border:3px solid white;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(5,150,105,0.5);">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/>
      </svg>
    </div>
  </div>`,
  iconSize: [40, 40],
  iconAnchor: [20, 40],
  popupAnchor: [0, -40]
});

const stopIcon = L.divIcon({
  className: 'custom-stop-icon',
  html: `<div style="width:30px;height:36px;position:relative;filter:drop-shadow(0 2px 5px rgba(0,0,0,0.25));">
    <svg viewBox="0 0 30 36" width="30" height="36" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M15 1C8.37 1 3 6.37 3 13c0 8.75 12 22 12 22S27 21.75 27 13C27 6.37 21.63 1 15 1z" fill="#ea580c" stroke="white" stroke-width="2"/>
      <circle cx="15" cy="13" r="5" fill="white"/>
    </svg>
  </div>`,
  iconSize: [30, 36],
  iconAnchor: [15, 36],
  popupAnchor: [0, -36]
});

// Ajusta el mapa para mostrar la ruta simulada (Almacén -> Destino) o la posición actual y paradas
const DriverMapBounds = ({ waypoints, currentCoords, simRoutePath, simOrderId }) => {
  const map = useMap();
  const lastFitKeyRef = useRef('');

  useEffect(() => {
    if (!map) return;

    if (simRoutePath && simRoutePath.length > 1) {
      const fitKey = `sim-${simOrderId || 'order'}-${simRoutePath.length}`;
      if (lastFitKeyRef.current !== fitKey) {
        const bounds = L.latLngBounds(simRoutePath.map(p => [p.lat, p.lng]));
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16, animate: true });
        lastFitKeyRef.current = fitKey;
      }
      return;
    }

    const points = [];
    if (currentCoords && currentCoords.lat && currentCoords.lng) {
      points.push([currentCoords.lat, currentCoords.lng]);
    }
    if (waypoints && waypoints.length > 0) {
      waypoints.forEach(wp => {
        if (wp.lat && wp.lng) points.push([wp.lat, wp.lng]);
      });
    }

    const liveKey = `live-${waypoints?.length || 0}-${currentCoords ? 'gps' : 'nogps'}`;
    if (lastFitKeyRef.current !== liveKey) {
      if (points.length === 1) {
        map.setView(points[0], 16, { animate: true });
      } else if (points.length > 1) {
        const bounds = L.latLngBounds(points);
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16, animate: true });
      }
      lastFitKeyRef.current = liveKey;
    }
  }, [map, currentCoords?.lat, currentCoords?.lng, waypoints?.length, simRoutePath, simOrderId]);
  return null;
};

// Cálculo de distancia ortodrómica (Haversine) en metros para validación de geocerca
const getDistanceInMeters = (lat1, lon1, lat2, lon2) => {
  if (lat1 === undefined || lon1 === undefined || lat2 === undefined || lon2 === undefined ||
      lat1 === null || lon1 === null || lat2 === null || lon2 === null) return 999999;
  const R = 6371e3;
  const phi1 = (Number(lat1) * Math.PI) / 180;
  const phi2 = (Number(lat2) * Math.PI) / 180;
  const deltaPhi = ((Number(lat2) - Number(lat1)) * Math.PI) / 180;
  const deltaLambda = ((Number(lon2) - Number(lon1)) * Math.PI) / 180;

  const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
            Math.cos(phi1) * Math.cos(phi2) *
            Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
};

export const DriverView = () => {
  const { user, refreshUser } = useAuth();
  const { socket, isConnected, sendDriverGPS, sendDriverRoute } = useSocket();
  const [activeTab, setActiveTab] = useState('ASSIGNED'); // 'ASSIGNED' | 'POOL'
  const [assignedOrders, setAssignedOrders] = useState([]);
  const [availableOrders, setAvailableOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [gpsActive, setGpsActive] = useState(true);
  const [selectedOrderForSignature, setSelectedOrderForSignature] = useState(null);
  const [statusMessage, setStatusMessage] = useState('GPS permanente activo: emitiendo señal en tiempo real.');
  const [operationalStatus, setOperationalStatus] = useState(user?.driver_status || user?.status || 'IDLE');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [disputeWarning, setDisputeWarning] = useState(null);
  const [peerDisputeAlert, setPeerDisputeAlert] = useState(null);
  const [currentCoords, setCurrentCoords] = useState(null);
  const [gpsGranted, setGpsGranted] = useState(false);
  const [gpsPromptBlocked, setGpsPromptBlocked] = useState(false);
  const [gpsErrorText, setGpsErrorText] = useState('');
  const lastCoordsRef = useRef(null);
  const [alarmCount, setAlarmCount] = useState(0);
  const [ackingReturn, setAckingReturn] = useState(false);
  const [tipModalOpen, setTipModalOpen] = useState(false);
  const [tipText, setTipText] = useState('');
  const [submittingTip, setSubmittingTip] = useState(false);
  const [simRunning, setSimRunning] = useState(false);
  const [simCompleted, setSimCompleted] = useState(false);
  const [simPreparing, setSimPreparing] = useState(false);
  const [simPosition, setSimPosition] = useState(null); // { lat, lng }
  const [simRoutePath, setSimRoutePath] = useState([]); // [{ lat, lng }]
  const [simActiveOrder, setSimActiveOrder] = useState(null);
  const [selectedSimOrderId, setSelectedSimOrderId] = useState('');
  const [detourBanner, setDetourBanner] = useState(null); // { status: 'recalculating' | 'recalculated', distanceOffMeters, durationSec, distanceMeters }
  const [returnRoutePath, setReturnRoutePath] = useState([]);
  const [loadingReturnRoute, setLoadingReturnRoute] = useState(false);
  const [returnSimRunning, setReturnSimRunning] = useState(false);
  const [movingAwayAlert, setMovingAwayAlert] = useState(null);
  const bestWarehouseDistRef = useRef(null);
  const recalcInFlightRef = useRef(false);
  const [lastSimHadDetour, setLastSimHadDetour] = useState(false);
  const [geofenceAlertOrder, setGeofenceAlertOrder] = useState(null);
  const [kycModalMode, setKycModalMode] = useState(null); // 'selfie' | 'document_front' | 'document_back'
  const [kycUploadData, setKycUploadData] = useState({ selfie: '', docFront: '', docBack: '' });
  const [submittingKyc, setSubmittingKyc] = useState(false);

  const kycStatus = user?.kyc_status || 'UNVERIFIED';
  const isKycVerified = kycStatus === 'VERIFIED';
  const simModeRef = useRef(false); // Bloquea GPS real tanto en ejecución como al llegar a destino
  const simRunIdRef = useRef(0);
  const simOriginRef = useRef({ lat: WAREHOUSE.lat, lng: WAREHOUSE.lng });
  const simTimerRef = useRef(null);
  const simStepRef = useRef(0);
  const lastRouteBroadcastRef = useRef('');

  const driverId = user?.driver_id || 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

  const loadData = async () => {
    try {
      setLoading(true);
      const [assignedRes, availableRes] = await Promise.all([
        api.get(`/orders?driver_id=${driverId}`),
        api.get('/orders?unassigned=true')
      ]);

      if (assignedRes.success) {
        setAssignedOrders(assignedRes.orders || []);
        // Si hay una orden disputada para este conductor, activar alarma urgente
        const disputed = (assignedRes.orders || []).find(o => o.is_disputed);
        if (disputed) {
          setDisputeWarning({
            order_id: disputed.id,
            tracking_number: disputed.tracking_number,
            client_name: disputed.client_name,
            client_phone: disputed.client_phone,
            reason: disputed.dispute_reason,
            driver_return_ack: disputed.driver_return_ack
          });
        }
      }
      if (availableRes.success) setAvailableOrders(availableRes.orders || []);
    } catch (err) {
      console.error('[DriverView Error]', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [driverId]);

  // Mantener sincronizado el pedido seleccionado por defecto para simular
  useEffect(() => {
    const validOrders = assignedOrders.filter(o => o.dest_lat && o.dest_lng);
    if (validOrders.length === 0) {
      if (selectedSimOrderId) setSelectedSimOrderId('');
      return;
    }
    const stillExists = validOrders.some(o => o.id === selectedSimOrderId);
    if (!stillExists) {
      const preferred = validOrders.find(o => o.status !== 'DELIVERED') || validOrders[0];
      setSelectedSimOrderId(preferred.id);
    }
  }, [assignedOrders, selectedSimOrderId]);

  // Reproductor nativo de tono de alarma pericial urgente (Web Audio API)
  const playSiren = () => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(440, ctx.currentTime + 0.35);
      gain.gain.setValueAtTime(0.28, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.5);
    } catch (_) {}
  };

  // Alarma cada 5 segundos al conductor reportado exigiendo retorno inmediato
  useEffect(() => {
    if (!disputeWarning || disputeWarning.driver_return_ack) return;

    playSiren();
    const interval = setInterval(() => {
      setAlarmCount(prev => prev + 1);
      playSiren();
    }, 5000);

    return () => clearInterval(interval);
  }, [disputeWarning]);

  const broadcastGps = async (lat, lng) => {
    const coords = { lat: Number(lat), lng: Number(lng) };
    lastCoordsRef.current = coords;
    setCurrentCoords(coords);
    sendDriverGPS({
      driver_id: driverId,
      driver_name: user?.full_name || 'Conductor',
      lat: coords.lat,
      lng: coords.lng
    });

    try {
      await api.post(`/drivers/${driverId}/location`, { lat: coords.lat, lng: coords.lng });
    } catch (_) {}
  };

  const requestGpsLocation = () => {
    setGpsErrorText('');
    if (!navigator.geolocation) {
      setGpsErrorText('Tu dispositivo no dispone de sensor GPS en el navegador.');
      if (!simModeRef.current) setGpsPromptBlocked(true);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setGpsGranted(true);
        setGpsPromptBlocked(false);
        setGpsActive(true);
        lastCoordsRef.current = { lat: Number(latitude), lng: Number(longitude) };
        if (simModeRef.current) return;
        setStatusMessage(`GPS activo — Transmitiendo coordenadas reales (${latitude.toFixed(5)}, ${longitude.toFixed(5)}).`);
        broadcastGps(latitude, longitude);
      },
      (err) => {
        console.warn('[Driver GPS Permiso]', err.message);
        if (!simModeRef.current) {
          setGpsPromptBlocked(true);
          setGpsErrorText('Permiso de GPS pendiente o denegado. Debes autorizar el acceso para emitir tu ubicación real.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Transmisión GPS permanente y automática para el repartidor
  useEffect(() => {
    let watchSubscriptionId = null;
    let keepAliveTimer = null;

    requestGpsLocation();

    if (navigator.geolocation) {
      watchSubscriptionId = navigator.geolocation.watchPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          lastCoordsRef.current = { lat: Number(latitude), lng: Number(longitude) };
          setGpsGranted(true);
          setGpsPromptBlocked(false);
          setGpsActive(true);

          // Si la simulación está en curso o estacionada en destino, no sobreescribir ni emitir GPS físico
          if (simModeRef.current) return;

          setStatusMessage(`GPS en vivo transmitiendo telemetría (${latitude.toFixed(5)}, ${longitude.toFixed(5)}).`);
          broadcastGps(latitude, longitude);
        },
        (error) => {
          console.warn('[Driver GPS Watch Warning]', error.message);
          if (!lastCoordsRef.current && !simModeRef.current) {
            setGpsPromptBlocked(true);
          }
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
      );
    } else {
      if (!simModeRef.current) setGpsPromptBlocked(true);
      setStatusMessage('Geolocalización por hardware no disponible.');
    }

    // Pulso constante cada 4 segundos con las últimas coordenadas REALES adquiridas
    keepAliveTimer = setInterval(() => {
      if (simModeRef.current) return;
      if (lastCoordsRef.current) {
        broadcastGps(lastCoordsRef.current.lat, lastCoordsRef.current.lng);
      }
    }, 4000);

    return () => {
      if (watchSubscriptionId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchSubscriptionId);
      }
      if (keepAliveTimer) {
        clearInterval(keepAliveTimer);
      }
    };
  }, [driverId, user]);

  // ─── Simulador Realista Unificado: Almacén Central -> Calles -> Destino exacto ───
  const emitSimPing = async (wp) => {
    setSimPosition({ lat: wp.lat, lng: wp.lng });
    setCurrentCoords({ lat: wp.lat, lng: wp.lng });

    sendDriverGPS({
      driver_id: driverId,
      driver_name: user?.full_name || 'Conductor',
      lat: wp.lat,
      lng: wp.lng
    });

    try {
      await api.post(`/drivers/${driverId}/location`, { lat: wp.lat, lng: wp.lng });
    } catch (_) { }
  };

  const startSimulation = async (explicitOrder = null, { simulateDetour = false } = {}) => {
    if (disputeWarning) {
      alert('Acción restringida: Tienes un pedido en disputa pericial. El modo simulación está inhabilitado por auditoría de despacho central para garantizar tu retorno con GPS real.');
      return;
    }
    if (simPreparing) return;

    const validOrders = assignedOrders.filter(o => o.dest_lat && o.dest_lng);
    const resolvedOrder = explicitOrder
      || validOrders.find(o => o.id === selectedSimOrderId)
      || validOrders.find(o => o.status !== 'DELIVERED')
      || validOrders[0];

    if (!resolvedOrder || !resolvedOrder.dest_lat || !resolvedOrder.dest_lng) {
      alert('No tienes ningún pedido asignado con coordenadas válidas para simular. Toma un paquete libre o espera una asignación.');
      return;
    }

    if (simTimerRef.current) {
      clearTimeout(simTimerRef.current);
      simTimerRef.current = null;
    }

    simRunIdRef.current += 1;
    const currentRunId = simRunIdRef.current;

    setSelectedSimOrderId(resolvedOrder.id);
    setSimActiveOrder(resolvedOrder);
    setDetourBanner(null);
    setLastSimHadDetour(simulateDetour);
    setSimPreparing(true);
    simModeRef.current = true;
    simOriginRef.current = { lat: WAREHOUSE.lat, lng: WAREHOUSE.lng };

    const dest = { lat: Number(resolvedOrder.dest_lat), lng: Number(resolvedOrder.dest_lng) };

    let initialRoadPath = [];
    let detourPlan = { cornerPt: null, detourSteps: [] };

    if (simulateDetour) {
      const plan = await fetchRouteWithDetourPlan(WAREHOUSE, dest);
      if (simRunIdRef.current !== currentRunId || !simModeRef.current) return;
      initialRoadPath = plan.mainPath.length > 2 ? plan.mainPath : densifyPathByMeters([WAREHOUSE, dest], 55, 32);
      detourPlan = { cornerPt: plan.cornerPt, detourSteps: plan.detourSteps };
    } else {
      const streetPoints = await fetchStreetRoutePoints([WAREHOUSE, dest]);
      if (simRunIdRef.current !== currentRunId || !simModeRef.current) return;
      initialRoadPath = streetPoints.length > 2 ? streetPoints : densifyPathByMeters([WAREHOUSE, dest], 55, 32);
    }

    let queue = densifyPathByMeters(initialRoadPath, 55, 36);

    // Si es simulación de desvío, cortar la cola inicial exactamente en la esquina real de cruce
    let cornerStepIndex = Math.max(3, Math.floor(queue.length * 0.35));
    if (simulateDetour && detourPlan.cornerPt && queue.length > 4) {
      let bestIdx = cornerStepIndex;
      let bestDist = Infinity;
      for (let i = 1; i < queue.length - 2; i++) {
        const d = calculateDistanceMeters(queue[i], detourPlan.cornerPt);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      cornerStepIndex = bestIdx;
    }

    setSimPreparing(false);
    setSimRoutePath(initialRoadPath);
    sendDriverRoute({
      driver_id: driverId,
      order_id: resolvedOrder.id,
      tracking_number: resolvedOrder.tracking_number,
      route_path: initialRoadPath
    });

    setSimRunning(true);
    setSimCompleted(false);
    setStatusMessage(
      simulateDetour
        ? `Simulación de desvío iniciada hacia ${resolvedOrder.tracking_number} — Girará en el cruce indicado para demostrar recálculo.`
        : `Simulando ruta desde Almacén Central hacia ${resolvedOrder.tracking_number} (${resolvedOrder.client_name}).`
    );

    // Emitir punto de partida exacto (Almacén Central)
    await emitSimPing(queue[0]);

    let stepIdx = 1;
    let detourInjected = false;
    let detourRecalculated = false;

    const runNextStep = async () => {
      if (simRunIdRef.current !== currentRunId || !simModeRef.current) return;

      // Al llegar a la esquina real elegida sobre la ruta, doblar paso a paso por la calle transversal
      if (simulateDetour && !detourInjected && stepIdx > cornerStepIndex) {
        detourInjected = true;
        if (detourPlan.detourSteps.length > 0) {
          queue = [...detourPlan.detourSteps];
          stepIdx = 0;
        }
      }

      if (stepIdx >= queue.length) {
        setSimRunning(false);
        setSimCompleted(true);
        const finalWp = queue[queue.length - 1] || dest;
        setStatusMessage(`Vehículo arribó a ${resolvedOrder.tracking_number} (${finalWp.lat.toFixed(5)}, ${finalWp.lng.toFixed(5)}). Geocerca autorizada (0m). Listo para firmar.`);
        return;
      }

      const wp = queue[stepIdx];
      await emitSimPing(wp);
      stepIdx += 1;

      // Detectar de forma natural cuando la unidad supera los 80m fuera de la ruta original y recalcular la más rápida
      if (simulateDetour && detourInjected && !detourRecalculated) {
        const offMeters = getMinDistanceToRouteMeters(wp, initialRoadPath);
        if (offMeters > 80) {
          detourRecalculated = true;
          setDetourBanner({ status: 'recalculating', distanceOffMeters: offMeters });
          setStatusMessage(`Desvío detectado (${offMeters}m fuera de la ruta). Calculando la próxima vía más rápida...`);

          await new Promise((r) => setTimeout(r, 850));
          if (simRunIdRef.current !== currentRunId || !simModeRef.current) return;

          const fastest = await fetchFastestStreetRoute(wp, dest);
          if (simRunIdRef.current !== currentRunId || !simModeRef.current) return;

          const newRoadPath = fastest.points.length > 1 ? fastest.points : [wp, dest];
          setSimRoutePath(newRoadPath);
          sendDriverRoute({
            driver_id: driverId,
            order_id: resolvedOrder.id,
            tracking_number: resolvedOrder.tracking_number,
            route_path: newRoadPath
          });

          setDetourBanner({
            status: 'recalculated',
            distanceOffMeters: offMeters,
            durationSec: fastest.durationSec,
            distanceMeters: fastest.distanceMeters
          });
          setStatusMessage(`Nueva ruta más rápida calculada (${(fastest.distanceMeters / 1000).toFixed(2)} km). Continuando hacia ${resolvedOrder.tracking_number}.`);

          queue = densifyPathByMeters(newRoadPath, 55, 30).slice(1);
          stepIdx = 0;
        }
      }

      if (stepIdx >= queue.length) {
        setSimRunning(false);
        setSimCompleted(true);
        setStatusMessage(`Vehículo arribó a ${resolvedOrder.tracking_number} (${wp.lat.toFixed(5)}, ${wp.lng.toFixed(5)}). Geocerca autorizada (0m). Listo para firmar.`);
        return;
      }

      simTimerRef.current = setTimeout(runNextStep, 950);
    };

    simTimerRef.current = setTimeout(runNextStep, 950);
  };

  const restartSimulation = (explicitOrder = null) => {
    setSimCompleted(false);
    startSimulation(explicitOrder || simActiveOrder, { simulateDetour: lastSimHadDetour });
  };

  const stopSimulation = () => {
    simRunIdRef.current += 1;
    if (simTimerRef.current) {
      clearTimeout(simTimerRef.current);
      simTimerRef.current = null;
    }
    simModeRef.current = false;
    setSimPreparing(false);
    setSimRunning(false);
    setSimCompleted(false);
    setSimPosition(null);
    setSimRoutePath([]);
    setSimActiveOrder(null);
    setDetourBanner(null);
    lastRouteBroadcastRef.current = '';
    sendDriverRoute({ driver_id: driverId, route_path: [] });

    if (lastCoordsRef.current) {
      setCurrentCoords(lastCoordsRef.current);
      broadcastGps(lastCoordsRef.current.lat, lastCoordsRef.current.lng);
      setStatusMessage(`GPS real restaurado (${lastCoordsRef.current.lat.toFixed(5)}, ${lastCoordsRef.current.lng.toFixed(5)}).`);
    } else {
      setCurrentCoords(null);
      setStatusMessage('GPS en espera: posición de referencia en Almacén Central.');
      sendDriverGPS({
        driver_id: driverId,
        driver_name: user?.full_name || 'Conductor',
        lat: WAREHOUSE.lat,
        lng: WAREHOUSE.lng
      });
      api.post(`/drivers/${driverId}/location`, { lat: WAREHOUSE.lat, lng: WAREHOUSE.lng }).catch(() => {});
      requestGpsLocation();
    }
  };

  // Cleanup al desmontar
  useEffect(() => () => {
    simRunIdRef.current += 1;
    if (simTimerRef.current) clearTimeout(simTimerRef.current);
  }, []);

  // Reclamar paquete libre para la ruta (bloqueado hasta aprobación KYC por Administrador)
  const handleClaimOrder = async (orderId) => {
    if (!isKycVerified) {
      alert('Acceso restringido: Tu verificación biométrica KYC debe ser aprobada por Despacho Central antes de poder tomar pedidos.');
      return;
    }
    try {
      const res = await api.patch(`/orders/${orderId}/claim`, {});
      if (res.success) {
        alert('Paquete tomado exitosamente. Ahora aparece en tus entregas asignadas.');
        loadData();
        setActiveTab('ASSIGNED');
      }
    } catch (err) {
      alert('Error al reclamar paquete: ' + err.message);
    }
  };

  const handleSubmitDriverKyc = async () => {
    if (!kycUploadData.selfie || !kycUploadData.docFront) {
      alert('Debes capturar tanto tu selfie facial en vivo como la foto frontal de tu cédula de identidad.');
      return;
    }
    try {
      setSubmittingKyc(true);
      const res = await api.post('/auth/kyc/submit', {
        kyc_selfie: kycUploadData.selfie,
        kyc_document_front: kycUploadData.docFront,
        kyc_document_back: kycUploadData.docBack || null
      });
      if (res.success) {
        alert('Documentación KYC enviada correctamente. Despacho Central revisará tu expediente.');
        await refreshUser();
      }
    } catch (err) {
      alert('Error al enviar KYC: ' + err.message);
    } finally {
      setSubmittingKyc(false);
    }
  };

  const handleStartDelivery = async (orderId) => {
    try {
      const res = await api.patch(`/orders/${orderId}/status`, {
        status: 'IN_TRANSIT'
      });
      if (res.success) {
        setAssignedOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, status: 'IN_TRANSIT' } : o))
        );
        setOperationalStatus('ON_DELIVERY');
        setStatusMessage('Estado: En Servicio / En Ruta. Transmitiendo GPS a clientes y central.');
      }
    } catch (err) {
      alert('Error al iniciar entrega: ' + err.message);
    }
  };

  const handleSaveSignature = async (signatureBase64) => {
    if (!selectedOrderForSignature) return;
    try {
      const res = await api.patch(`/orders/${selectedOrderForSignature.id}/status`, {
        status: 'DELIVERED',
        signature_data: signatureBase64,
        delivery_notes: 'Entrega confirmada con firma digital por receptor.'
      });

      if (res.success) {
        const remainingPending = assignedOrders.filter(
          (o) => o.id !== selectedOrderForSignature.id && (o.status === 'ASSIGNED' || o.status === 'IN_TRANSIT')
        ).length;
        setAssignedOrders((prev) =>
          prev.map((o) =>
            o.id === selectedOrderForSignature.id
              ? { ...o, status: 'DELIVERED', signature_data: signatureBase64 }
              : o
          )
        );
        setSelectedOrderForSignature(null);
        if (remainingPending === 0 && operationalStatus !== 'OFFLINE') {
          setOperationalStatus('IDLE');
          setStatusMessage('Todas las entregas completadas. Estado actualizado automáticamente a Disponible.');
        }
      }
    } catch (err) {
      alert('Error al registrar entrega: ' + err.message);
    }
  };

  const hasInTransitOrders = assignedOrders.some((o) => o.status === 'IN_TRANSIT');
  const isInRoute = operationalStatus === 'ON_DELIVERY' || hasInTransitOrders;

  // Cambio de estado operativo por el chofer (En servicio, Disponible, No operativo)
  const handleStatusChange = async (newStatus) => {
    if (newStatus === 'IDLE' && isInRoute) {
      return;
    }
    try {
      setUpdatingStatus(true);
      const res = await api.patch(`/drivers/${driverId}/status`, {
        status: newStatus,
        is_available: newStatus !== 'OFFLINE'
      });
      if (res.success) {
        setOperationalStatus(newStatus);
        setStatusMessage(
          newStatus === 'ON_DELIVERY'
            ? 'Estado: En Servicio / En Ruta. Transmitiendo GPS a clientes y central.'
            : newStatus === 'IDLE'
              ? 'Estado: Disponible en Almacén. Listo para recibir nuevas órdenes.'
              : 'Estado: Fuera de Servicio / No Operativo. Turno finalizado.'
        );
      }
    } catch (err) {
      alert('Error al actualizar estado operativo: ' + err.message);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAcknowledgeReturn = async () => {
    if (!disputeWarning?.order_id) return;
    try {
      setAckingReturn(true);
      const res = await api.post(`/orders/${disputeWarning.order_id}/ack-return`);
      if (res.success) {
        setDisputeWarning(prev => ({ ...prev, driver_return_ack: true }));
        alert('Acuse de recibo confirmado. Continúa tu trayecto seguro hacia el Almacén Central.');
      }
    } catch (err) {
      alert('Error al confirmar retorno: ' + err.message);
    } finally {
      setAckingReturn(false);
    }
  };

  const handleSubmitTip = async (e) => {
    e.preventDefault();
    if (!peerDisputeAlert?.order_id || !tipText.trim()) return;
    try {
      setSubmittingTip(true);
      const res = await api.post(`/orders/${peerDisputeAlert.order_id}/dispute-tip`, {
        tip_text: tipText.trim()
      });
      if (res.success) {
        alert('Aporte de información enviado con éxito a la central de despacho.');
        setTipModalOpen(false);
        setTipText('');
        setPeerDisputeAlert(null);
      }
    } catch (err) {
      alert('Error al enviar aporte: ' + err.message);
    } finally {
      setSubmittingTip(false);
    }
  };

  // Escuchar alertas de auditoría por disputas de entrega (para chofer implicado y compañeros)
  useEffect(() => {
    if (socket) {
      const handleDispute = (alertData) => {
        if (alertData.driver_id === driverId) {
          setDisputeWarning(alertData);
        } else {
          setPeerDisputeAlert(alertData);
        }
      };
      const handleKycUpdated = (data) => {
        if (data?.userId === user?.id || data?.driverId === driverId) {
          refreshUser();
          loadData();
        }
      };
      const handleDriverStatusUpdated = (data) => {
        if (data?.driver_id === driverId && data?.status) {
          setOperationalStatus(data.status);
        }
      };
      const handleDisputeResolved = (data) => {
        setDisputeWarning((prev) => (prev && prev.order_id === data.order_id ? null : prev));
        setPeerDisputeAlert((prev) => (prev && prev.order_id === data.order_id ? null : prev));
        loadData();
      };
      const handleOrderChanged = (ord) => {
        if (!ord) return;
        if (!ord.assigned_driver_id && (ord.status === 'PENDING' || ord.status === 'ASSIGNED')) {
          if (!ord.excluded_driver_id || String(ord.excluded_driver_id) !== String(driverId)) {
            setAvailableOrders((prev) => [ord, ...prev.filter((o) => o.id !== ord.id)]);
          }
        } else {
          setAvailableOrders((prev) => prev.filter((o) => o.id !== ord.id));
        }
      };
      socket.on('alert:delivery_dispute', handleDispute);
      socket.on('driver:kyc_updated', handleKycUpdated);
      socket.on('driver:status_updated', handleDriverStatusUpdated);
      socket.on('dispute:resolved', handleDisputeResolved);
      socket.on('order:created', handleOrderChanged);
      socket.on('order:updated', handleOrderChanged);

      if (isConnected && driverId) {
        socket.emit('driver:online', { driver_id: driverId });
      }

      return () => {
        socket.off('alert:delivery_dispute', handleDispute);
        socket.off('driver:kyc_updated', handleKycUpdated);
        socket.off('driver:status_updated', handleDriverStatusUpdated);
        socket.off('dispute:resolved', handleDisputeResolved);
        socket.off('order:created', handleOrderChanged);
        socket.off('order:updated', handleOrderChanged);
      };
    }
  }, [socket, isConnected, driverId]);

  const activeCoords = simPosition || currentCoords || { lat: WAREHOUSE.lat, lng: WAREHOUSE.lng };

  const generateWarehouseReturnRoute = async (originCoords, shouldScroll = true) => {
    if (!originCoords?.lat || !originCoords?.lng) return;
    try {
      setLoadingReturnRoute(true);
      const fast = await fetchFastestStreetRoute(originCoords, WAREHOUSE);
      let pts = fast?.points || [];
      if (pts.length < 2) {
        pts = await fetchStreetRoutePoints([originCoords, WAREHOUSE]);
      }
      if (pts.length >= 2) {
        setReturnRoutePath(pts);
        const distWh = calculateDistanceMeters(originCoords, WAREHOUSE);
        bestWarehouseDistRef.current = distWh;
        setMovingAwayAlert(null);
        if (socket && isConnected && driverId) {
          socket.emit('driver:route_update', {
            driver_id: driverId,
            tracking_number: disputeWarning?.tracking_number || null,
            points: pts
          });
        }
      }
      if (shouldScroll) {
        const el = document.getElementById('driver-map-section');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }
    } finally {
      setLoadingReturnRoute(false);
    }
  };

  // Monitoreo continuo de desvío y alejamiento durante retorno al Almacén
  useEffect(() => {
    if (!disputeWarning) {
      setReturnRoutePath([]);
      setMovingAwayAlert(null);
      bestWarehouseDistRef.current = null;
      return;
    }
    if (returnRoutePath.length < 2 || !activeCoords?.lat || !activeCoords?.lng) return;

    const distWh = calculateDistanceMeters(activeCoords, WAREHOUSE);
    if (bestWarehouseDistRef.current === null || distWh < bestWarehouseDistRef.current) {
      bestWarehouseDistRef.current = distWh;
      setMovingAwayAlert(null);
    } else if (distWh > bestWarehouseDistRef.current + 60) {
      setMovingAwayAlert({
        awayMeters: Math.round(distWh - bestWarehouseDistRef.current),
        currentMeters: Math.round(distWh)
      });
    }

    const offMeters = getMinDistanceToRouteMeters(activeCoords, returnRoutePath);
    if (offMeters > 80 && !recalcInFlightRef.current) {
      recalcInFlightRef.current = true;
      setDetourBanner({ status: 'recalculating', distanceOffMeters: Math.round(offMeters) });
      fetchFastestStreetRoute(activeCoords, WAREHOUSE)
        .then((fast) => {
          if (fast?.points?.length >= 2) {
            setReturnRoutePath(fast.points);
            setDetourBanner({
              status: 'recalculated',
              distanceOffMeters: Math.round(offMeters),
              durationSec: fast.durationSec,
              distanceMeters: fast.distanceMeters
            });
            if (socket && isConnected && driverId) {
              socket.emit('driver:route_update', {
                driver_id: driverId,
                tracking_number: disputeWarning.tracking_number,
                points: fast.points
              });
            }
          }
        })
        .finally(() => {
          recalcInFlightRef.current = false;
        });
    }
  }, [disputeWarning?.order_id, activeCoords.lat, activeCoords.lng, returnRoutePath.length]);

  const distToWarehouseMeters = calculateDistanceMeters(activeCoords, WAREHOUSE);
  const isNearWarehouse = distToWarehouseMeters <= 120;

  const runReturnSimulation = async (mode = 'ARRIVE') => {
    if (!disputeWarning || returnSimRunning) return;
    const runId = ++simRunIdRef.current;
    simModeRef.current = true;
    setReturnSimRunning(true);
    setDetourBanner(null);

    const el = document.getElementById('driver-map-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });

    try {
      let origin = { lat: activeCoords.lat, lng: activeCoords.lng };
      if (mode === 'ARRIVE' && calculateDistanceMeters(origin, WAREHOUSE) <= 150) {
        origin = { lat: 10.0365, lng: -69.2575 };
      }

      // Asegurar ruta de retorno de referencia hacia el Almacén Central
      let refReturnPts = returnRoutePath;
      if (refReturnPts.length < 2 || mode === 'ARRIVE') {
        const fastRef = await fetchFastestStreetRoute(origin, WAREHOUSE);
        refReturnPts = fastRef?.points?.length >= 2
          ? fastRef.points
          : await fetchStreetRoutePoints([origin, WAREHOUSE]);
        if (refReturnPts.length >= 2) {
          setReturnRoutePath(refReturnPts);
          bestWarehouseDistRef.current = calculateDistanceMeters(origin, WAREHOUSE);
        }
      }

      let drivePoints = refReturnPts;
      if (mode === 'FLEE') {
        // Calcular objetivo en dirección contraria al Almacén Central (~1.2 km)
        const dLat = origin.lat - WAREHOUSE.lat;
        const dLng = origin.lng - WAREHOUSE.lng;
        const mag = Math.hypot(dLat, dLng);
        const fleeTarget = mag > 0.001
          ? { lat: origin.lat + (dLat / mag) * 0.011, lng: origin.lng + (dLng / mag) * 0.011 }
          : { lat: 10.0415, lng: -69.2525 };

        const fastFlee = await fetchFastestStreetRoute(origin, fleeTarget);
        const rawFlee = fastFlee?.points?.length >= 2
          ? fastFlee.points
          : await fetchStreetRoutePoints([origin, fleeTarget]);
        drivePoints = rawFlee.length >= 2 ? rawFlee : [origin, fleeTarget];
      }

      const denseSteps = densifyPathByMeters(drivePoints, 45);
      for (let i = 0; i < denseSteps.length; i++) {
        if (simRunIdRef.current !== runId) return;
        const pt = denseSteps[i];
        setSimPosition(pt);
        setCurrentCoords(pt);

        if (socket && isConnected && driverId) {
          socket.emit('driver:send_gps', {
            driver_id: driverId,
            lat: pt.lat,
            lng: pt.lng,
            timestamp: new Date().toISOString()
          });
        }
        if (driverId) {
          api.post(`/drivers/${driverId}/location`, { lat: pt.lat, lng: pt.lng }).catch(() => {});
        }

        await new Promise((r) => setTimeout(r, 200));
      }

      if (mode === 'ARRIVE' && simRunIdRef.current === runId) {
        setDisputeWarning((prev) => (prev ? { ...prev, driver_return_ack: true, driver_arrived_warehouse_at: true } : prev));
      }
    } finally {
      if (simRunIdRef.current === runId) {
        setReturnSimRunning(false);
      }
    }
  };
  const livePendingWaypoints = assignedOrders
    .filter(o => o.dest_lat && o.dest_lng && o.status !== 'DELIVERED')
    .map(o => ({ lat: Number(o.dest_lat), lng: Number(o.dest_lng) }));

  // Ruta única compartida (simulada desde Almacén o real por calles desde posición actual)
  const unifiedDriverRoute = useUnifiedRoute(
    [activeCoords, ...livePendingWaypoints],
    simRoutePath.length > 1 ? simRoutePath : null
  );

  // Mantener sincronizada la ruta en vivo con Admin y Cliente incluso fuera de simulación
  useEffect(() => {
    if (!isConnected || !driverId || simRunning || simPreparing || simCompleted || simRoutePath.length > 1) return;
    if (!Array.isArray(unifiedDriverRoute) || unifiedDriverRoute.length < 2) return;

    const first = unifiedDriverRoute[0];
    const last = unifiedDriverRoute[unifiedDriverRoute.length - 1];
    const key = `${unifiedDriverRoute.length}:${first[0].toFixed(4)},${first[1].toFixed(4)}:${last[0].toFixed(4)},${last[1].toFixed(4)}`;
    if (lastRouteBroadcastRef.current === key) return;

    lastRouteBroadcastRef.current = key;
    sendDriverRoute({
      driver_id: driverId,
      route_path: unifiedDriverRoute.map(([lat, lng]) => ({ lat, lng }))
    });
  }, [isConnected, driverId, simRunning, simPreparing, simCompleted, simRoutePath.length, unifiedDriverRoute]);

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">

      {/* Bloqueo Modal Obligatorio: Requiere GPS Activo en el Móvil */}
      {(!gpsGranted || gpsPromptBlocked) && !simRunning && !simCompleted && !simPreparing && createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-6 sm:p-8 text-center space-y-5 shadow-2xl animate-in zoom-in-95">
            <div className="w-16 h-16 rounded-3xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center mx-auto shadow-xs">
              <Radio className="w-8 h-8 animate-pulse text-orange-600" />
            </div>

            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                Geolocalización GPS Obligatoria
              </h2>
              <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                Para operar como repartidor en la plataforma y despachar pedidos, el sistema requiere acceso a la ubicación en tiempo real de tu celular.
              </p>
            </div>

            {gpsErrorText && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs font-medium">
                {gpsErrorText}
              </div>
            )}

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={requestGpsLocation}
                className="w-full py-3 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs rounded-xl shadow-sm transition flex items-center justify-center gap-2"
              >
                <Radio className="w-4 h-4" />
                <span>Activar GPS de mi Dispositivo</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setGpsGranted(true);
                  setGpsPromptBlocked(false);
                  startSimulation();
                }}
                className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition"
              >
                Activar Modo Simulación en Campus
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Banner de Control KYC Obligatorio para Repartidores */}
      {!isKycVerified && (
        <div
          className={`p-5 rounded-3xl border shadow-xs space-y-3 ${
            kycStatus === 'REJECTED'
              ? 'bg-rose-50 border-rose-300 text-rose-950'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`p-2.5 rounded-2xl text-white shrink-0 ${
                kycStatus === 'REJECTED' ? 'bg-rose-600' : 'bg-amber-600'
              }`}
            >
              <Lock className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold">
                  {kycStatus === 'PENDING'
                    ? 'Expediente KYC en Revisión por Despacho Central'
                    : kycStatus === 'REJECTED'
                      ? 'Verificación KYC Rechazada — Actualización Requerida'
                      : 'Verificación de Identidad KYC Pendiente'}
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/80 border border-current/20 uppercase">
                  Estado: {kycStatus}
                </span>
              </div>
              <p className="text-xs mt-1 leading-relaxed opacity-90">
                {kycStatus === 'PENDING'
                  ? 'Ya recibimos tu cédula y selfie facial. Por seguridad operativa, no podrás tomar pedidos de la bolsa libre hasta que un Administrador apruebe tu expediente.'
                  : kycStatus === 'REJECTED'
                    ? `Motivo indicado por auditoría: ${user?.kyc_notes || 'Documentación ilegible o discrepancia facial'}. Vuelve a capturar tu selfie y cédula para habilitar tu cuenta.`
                    : 'Debes enviar tu selfie facial en vivo y cédula de identidad para que el Administrador autorice tu cuenta y puedas tomar pedidos.'}
              </p>
            </div>
          </div>

          {kycStatus !== 'PENDING' && (
            <div className="pt-2 border-t border-black/10 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setKycModalMode('SELFIE')}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl border text-xs font-bold transition ${
                    kycUploadData.selfie
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Camera className="w-4 h-4 text-orange-600" />
                    <span>1. Selfie Facial</span>
                  </span>
                  <span>{kycUploadData.selfie ? 'Capturada' : 'Capturar'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setKycModalMode('DOCUMENT_FRONT')}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl border text-xs font-bold transition ${
                    kycUploadData.docFront
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-orange-600" />
                    <span>2. Cédula Frontal</span>
                  </span>
                  <span>{kycUploadData.docFront ? 'Capturada' : 'Capturar'}</span>
                </button>
              </div>

              <button
                type="button"
                disabled={submittingKyc || !kycUploadData.selfie || !kycUploadData.docFront}
                onClick={handleSubmitDriverKyc}
                className="w-full py-2.5 px-4 bg-slate-900 hover:bg-orange-600 text-white rounded-xl text-xs font-bold transition disabled:opacity-50"
              >
                {submittingKyc ? 'Enviando expediente...' : 'Enviar Expediente KYC a Revisión'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Alerta de Retorno Inmediato para Conductor Implicado (Alarma Activa cada 5s) */}
      {disputeWarning && (
        <div className={`p-6 rounded-3xl border-2 shadow-lg space-y-4 animate-in fade-in duration-200 ${
          disputeWarning.driver_return_ack
            ? 'bg-amber-50 border-amber-300 text-amber-950'
            : 'bg-rose-50 border-rose-400 text-rose-950 ring-4 ring-rose-200/60 animate-pulse'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={`p-3 rounded-2xl text-white shrink-0 ${
                disputeWarning.driver_return_ack ? 'bg-amber-600' : 'bg-rose-600'
              }`}>
                <ShieldAlert className="w-7 h-7" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-bold tracking-tight">
                    {disputeWarning.driver_return_ack
                      ? 'INSTRUCCIÓN: RETORNO EN PROCESO A BASE'
                      : '¡URGENTE: ORDEN DE RETORNO AL ALMACÉN CENTRAL!'}
                  </h3>
                  {!disputeWarning.driver_return_ack && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-600 text-white flex items-center gap-1 animate-ping">
                      <Volume2 className="w-3 h-3" />
                      <span>Alarma 5s activa</span>
                    </span>
                  )}
                </div>
                <p className="text-xs text-rose-800 font-semibold font-mono mt-0.5">
                  Guía: {disputeWarning.tracking_number}
                </p>
              </div>
            </div>

            {disputeWarning.driver_return_ack ? (
              <span className="text-xs font-bold px-3 py-1 bg-amber-100 text-amber-800 border border-amber-300 rounded-full shrink-0">
                Retorno Confirmado
              </span>
            ) : (
              <button
                onClick={handleAcknowledgeReturn}
                disabled={ackingReturn}
                className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold rounded-xl transition shadow-sm shrink-0 flex items-center gap-1.5"
              >
                <span>{ackingReturn ? 'Confirmando...' : 'Confirmar Retorno a Base'}</span>
              </button>
            )}
          </div>

          <p className="text-xs leading-relaxed text-slate-800 font-medium">
            El cliente <strong className="font-bold">{disputeWarning.client_name || 'del pedido'}</strong> reportó formalmente <strong>NO HABER RECIBIDO</strong> el paquete y desconoce la firma. Debes suspender la ruta de despacho y presentarte en el Almacén Central (Cabudare Centro) para auditar la entrega.
          </p>

          {/* Widget de Telemetría Satelital y Conexión de Red */}
          <div className="p-3.5 bg-white/90 border border-rose-200/90 rounded-2xl grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs shadow-2xs">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200">
                <Wifi className="w-4 h-4 animate-pulse" />
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block font-semibold">Estado de Red Satelital:</span>
                <span className="font-bold text-slate-800">
                  {navigator.onLine ? 'Conectado a Internet' : 'Sin Señal Móvil'} · {isConnected ? 'Central en Vivo' : 'Reconectando'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-orange-50 text-orange-600 border border-orange-200">
                <Compass className="w-4 h-4" />
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block font-semibold">Telemetría Transmitida:</span>
                <span className="font-bold font-mono text-slate-800">
                  {currentCoords?.lat ? `${currentCoords.lat.toFixed(4)}, ${currentCoords.lng.toFixed(4)}` : 'Obteniendo GPS real...'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              disabled={!isNearWarehouse && !disputeWarning.driver_arrived_warehouse_at}
              onClick={async () => {
                try {
                  const res = await api.post(`/orders/${disputeWarning.order_id}/dispute/arrived-warehouse`, {
                    lat: activeCoords.lat,
                    lng: activeCoords.lng
                  });
                  if (res.success) {
                    setDisputeWarning((prev) => (prev ? { ...prev, driver_return_ack: true, driver_arrived_warehouse_at: true } : prev));
                  }
                } catch (err) {
                  alert(err.message || 'Debes estar a <= 120m del Almacén Central.');
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-600 text-white text-xs font-bold rounded-xl transition shadow-xs"
              title={!isNearWarehouse ? `Debes acercarte a <= 120m del Almacén (estás a ${Math.round(distToWarehouseMeters)}m)` : 'Confirmar llegada al Almacén Central'}
            >
              <Warehouse className="w-4 h-4" />
              <span>
                {disputeWarning.driver_arrived_warehouse_at
                  ? 'Llegada al Almacén Reportada'
                  : isNearWarehouse
                    ? 'Ya llegué al Almacén Central'
                    : `A ${Math.round(distToWarehouseMeters)}m del Almacén (≤120m)`}
              </span>
            </button>

            <button
              type="button"
              disabled={loadingReturnRoute}
              onClick={() => generateWarehouseReturnRoute(activeCoords, true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold rounded-xl transition shadow-xs"
            >
              <Navigation className="w-4 h-4 text-emerald-400" />
              <span>{loadingReturnRoute ? 'Calculando Ruta...' : 'Ver Ruta Interna de Retorno al Almacén'}</span>
            </button>

            <button
              type="button"
              disabled={returnSimRunning}
              onClick={() => runReturnSimulation('ARRIVE')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition shadow-xs"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{returnSimRunning ? 'Simulando...' : 'Simular Llegada al Almacén'}</span>
            </button>

            <button
              type="button"
              disabled={returnSimRunning}
              onClick={() => runReturnSimulation('FLEE')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition shadow-xs"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Simular Huida / Desvío</span>
            </button>

            {!disputeWarning.driver_return_ack && (
              <span className="text-[11px] text-rose-700 italic font-medium">
                Al confirmar retorno se desactiva la alarma sonora en tu terminal.
              </span>
            )}
          </div>
        </div>
      )}

      {/* Alerta de Colaboración de Flota (Compañeros Choferes) */}
      {peerDisputeAlert && !disputeWarning && (
        <div className="bg-amber-50 border-2 border-amber-300 p-5 rounded-3xl shadow-sm text-amber-950 space-y-3 animate-in fade-in">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-amber-600 text-white rounded-xl">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <span className="font-bold text-xs uppercase tracking-wider text-amber-800">
                  Alerta de Flota: Entrega en Investigación
                </span>
                <p className="text-xs font-bold text-slate-900 mt-0.5">
                  Guía: {peerDisputeAlert.tracking_number}
                </p>
              </div>
            </div>
            <button
              onClick={() => setPeerDisputeAlert(null)}
              className="text-xs font-semibold text-amber-600 hover:text-amber-800"
            >
              Ignorar
            </button>
          </div>

          <p className="text-xs text-amber-900 leading-relaxed font-medium">
            Se ha reportado una presunta entrega no reconocida en la ruta. Si circulaste cerca de la zona o tienes información relevante sobre la unidad o la entrega, colabora con el despacho central.
          </p>

          <button
            onClick={() => setTipModalOpen(true)}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition shadow-xs flex items-center gap-1.5"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Aportar Información sobre este Pedido</span>
          </button>
        </div>
      )}

      {/* Driver Header Profile Card */}
      <PageHero
        icon={Navigation}
        eyebrow="Operador"
        title={user?.full_name || 'Conductor'}
        subtitle="Terminal móvil de ruta, entregas en vivo y evidencias digitales."
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] uppercase font-bold px-2.5 py-0.5 rounded-full bg-white/10 text-orange-200 border border-white/15">
              {user?.vehicle_type || 'Vehículo'}
            </span>
            {user?.kyc_status === 'VERIFIED' ? (
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/25 inline-flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                <span>KYC Verificado</span>
              </span>
            ) : user?.kyc_status === 'PENDING' ? (
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/25">
                KYC en Revisión
              </span>
            ) : null}
          </div>
        }
        actions={
          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
            <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
            <span>GPS Activo</span>
          </div>
        }
      />

      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-card space-y-4">
        {/* Selector de Estado Operativo del Conductor */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Mi Estado de Turno
            </span>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${operationalStatus === 'ON_DELIVERY'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : operationalStatus === 'IDLE'
                  ? 'bg-orange-50 text-orange-700 border-orange-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}>
              {operationalStatus === 'ON_DELIVERY'
                ? 'En Ruta / En Servicio'
                : operationalStatus === 'IDLE'
                  ? 'Disponible en Base'
                  : 'No Operativo (Fuera de Turno)'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              onClick={() => handleStatusChange('ON_DELIVERY')}
              disabled={updatingStatus}
              className={`py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border ${operationalStatus === 'ON_DELIVERY'
                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
            >
              <span className={`w-2 h-2 rounded-full ${operationalStatus === 'ON_DELIVERY' ? 'bg-white' : 'bg-emerald-500'}`} />
              <span className="truncate">En Servicio</span>
            </button>

            <button
              onClick={() => handleStatusChange('IDLE')}
              disabled={updatingStatus || isInRoute}
              title={isInRoute ? 'No disponible mientras estás en ruta o con entregas en tránsito' : 'Marcar como disponible en base'}
              className={`py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border ${operationalStatus === 'IDLE'
                  ? 'bg-orange-600 text-white border-orange-700 shadow-xs'
                  : isInRoute
                    ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
            >
              <span className={`w-2 h-2 rounded-full ${operationalStatus === 'IDLE' ? 'bg-white' : 'bg-orange-500'}`} />
              <span className="truncate">Disponible</span>
            </button>

            <button
              onClick={() => handleStatusChange('OFFLINE')}
              disabled={updatingStatus}
              className={`py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border ${operationalStatus === 'OFFLINE'
                  ? 'bg-slate-800 text-white border-slate-900 shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span className="truncate">No Operativo</span>
            </button>
          </div>
        </div>

        {statusMessage && (
          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 p-2.5 rounded-xl flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}
      </div>

      {/* Mapa de Ruta en Vivo + Simulador de Recorrido para Defensa */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                <Layers className="w-4 h-4 text-orange-600" />
                <span>Telemetría GPS en Vivo (Ubicación de tu Celular)</span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
                <span>Lat: {activeCoords.lat.toFixed(5)}, Lng: {activeCoords.lng.toFixed(5)}</span>
                {simRunning && <span className="text-orange-600 font-semibold">· Simulación en Curso</span>}
                {simCompleted && <span className="text-emerald-600 font-semibold">· Estacionado en Destino</span>}
              </p>
            </div>

            {disputeWarning && (
              <span className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 text-xs font-bold self-start sm:self-auto">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>Simulación Bloqueada por Disputa</span>
              </span>
            )}
          </div>

          {!disputeWarning && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2.5 bg-slate-50 border border-slate-200/80 rounded-2xl">
              {assignedOrders.filter(o => o.dest_lat && o.dest_lng).length > 0 ? (
                <>
                  <select
                    value={selectedSimOrderId}
                    disabled={simRunning || simPreparing}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedSimOrderId(nextId);
                      if (simCompleted) {
                        setSimCompleted(false);
                        setSimRoutePath([]);
                        setSimActiveOrder(null);
                      }
                    }}
                    className="flex-1 min-w-0 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 disabled:opacity-60"
                    title="Selecciona el pedido específico a simular desde el Almacén Central"
                  >
                    {assignedOrders
                      .filter(o => o.dest_lat && o.dest_lng)
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.tracking_number} — {o.client_name} ({o.status === 'DELIVERED' ? 'Entregado' : o.status === 'IN_TRANSIT' ? 'En Ruta' : 'Asignado'})
                        </option>
                      ))}
                  </select>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {simPreparing ? (
                      <button
                        type="button"
                        disabled
                        className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-orange-400 text-white text-xs font-bold cursor-wait"
                      >
                        <RotateCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Trazando Ruta...</span>
                      </button>
                    ) : simRunning ? (
                      <button
                        type="button"
                        onClick={stopSimulation}
                        className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-bold shadow-xs transition"
                      >
                        <Square className="w-3.5 h-3.5" />
                        <span>Detener Simulación</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => startSimulation(null, { simulateDetour: false })}
                          className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shadow-xs transition"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Simular Recorrido</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startSimulation(null, { simulateDetour: true })}
                          className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition"
                          title="Simula que el repartidor se sale de la ruta y recalcula la vía más rápida automáticamente"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>Simular Desvío + Recálculo</span>
                        </button>
                        {(simCompleted || simPosition) && (
                          <button
                            type="button"
                            onClick={stopSimulation}
                            className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold transition"
                          >
                            Volver a GPS Real
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </>
              ) : (
                <div className="w-full text-xs text-slate-500 py-1 px-2 flex items-center justify-between gap-2">
                  <span>Asigna o reclama al menos un pedido con ubicación para simular su ruta desde el Almacén Central.</span>
                </div>
              )}
            </div>
          )}
        </div>

        {detourBanner && (
          <div
            className={`flex items-center gap-2 text-xs p-3 rounded-xl border font-semibold ${
              detourBanner.status === 'recalculating'
                ? 'bg-amber-50 border-amber-300 text-amber-900 animate-pulse'
                : 'bg-indigo-50 border-indigo-200 text-indigo-900'
            }`}
          >
            <AlertTriangle className={`w-4 h-4 shrink-0 ${detourBanner.status === 'recalculating' ? 'text-amber-600' : 'text-indigo-600'}`} />
            <span>
              {detourBanner.status === 'recalculating'
                ? `¡Desvío detectado (${detourBanner.distanceOffMeters}m fuera de la ruta)! Calculando automáticamente la próxima ruta más rápida...`
                : `Ruta recalculada tras desvío (${detourBanner.distanceOffMeters}m): nuevo trayecto más rápido (${(detourBanner.distanceMeters / 1000).toFixed(2)} km${detourBanner.durationSec ? ` · ~${Math.max(1, Math.round(detourBanner.durationSec / 60))} min` : ''}) sincronizado en Driver, Admin y Cliente.`}
            </span>
          </div>
        )}

        {movingAwayAlert && (
          <div className="flex items-center gap-2.5 text-xs p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-900 font-semibold animate-pulse">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>
              ¡Advertencia! Te estás alejando del Almacén Central (+{movingAwayAlert.awayMeters}m, distancia actual: {movingAwayAlert.currentMeters}m). Retoma la ruta; tu recorrido está siendo guardado para auditoría forense.
            </span>
          </div>
        )}

        {simRunning && simActiveOrder && (
          <div className="flex items-center gap-2 text-xs text-orange-800 bg-orange-50 border border-orange-200 p-2.5 rounded-xl">
            <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse shrink-0" />
            <span>
              Recorrido en curso desde <strong>Almacén Central</strong> hacia <strong>{simActiveOrder.tracking_number}</strong> ({simActiveOrder.client_name}). El GPS físico permanece pausado.
            </span>
          </div>
        )}

        {simCompleted && simActiveOrder && (
          <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span>
              Vehículo arribó a <strong>{simActiveOrder.tracking_number}</strong> ({simActiveOrder.delivery_address}). Distancia: 0m (geocerca autorizada para firmar).
            </span>
          </div>
        )}

        <div id="driver-map-section" className="w-full h-[260px] sm:h-[320px] rounded-2xl overflow-hidden border border-slate-200 relative">
          <MapContainer
            center={[activeCoords.lat, activeCoords.lng]}
            zoom={16}
            className="w-full h-full"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              maxZoom={19}
            />

            <DriverMapBounds
              waypoints={assignedOrders.filter(o => o.dest_lat && o.dest_lng).map(o => ({
                lat: Number(o.dest_lat), lng: Number(o.dest_lng)
              }))}
              currentCoords={activeCoords}
              simRoutePath={simRoutePath}
              simOrderId={simActiveOrder?.id}
            />

            {/* Marcador Permanente del Conductor (GPS Real del Teléfono o Simulación) */}
            <Marker position={[activeCoords.lat, activeCoords.lng]} icon={driverIcon}>
              <Popup>
                <div className="text-xs p-1">
                  <strong className="text-emerald-700 block">{user?.full_name || 'Conductor'}</strong>
                  <span className="text-slate-700 font-medium block">
                    {simRunning
                      ? `En ruta simulada (${simActiveOrder?.tracking_number || 'Pedido'})`
                      : simCompleted
                        ? `Arribó a destino simulado (${simActiveOrder?.tracking_number || 'Pedido'})`
                        : 'GPS Real desde Celular'}
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {activeCoords.lat.toFixed(5)}, {activeCoords.lng.toFixed(5)}
                  </span>
                </div>
              </Popup>
            </Marker>

            {/* Almacén Central de Referencia */}
            <Marker position={[WAREHOUSE.lat, WAREHOUSE.lng]} icon={warehouseIcon}>
              <Popup>
                <div className="text-xs p-1">
                  <strong className="text-slate-900 block">Almacén Central LogiTrack</strong>
                  <span className="text-slate-500">Cabudare Centro</span>
                </div>
              </Popup>
            </Marker>

            {/* Si hay disputa activa, ruta OSRM de retorno al Almacén Central */}
            {disputeWarning && (
              returnRoutePath.length > 1 ? (
                <UnifiedRouteLayer positions={returnRoutePath} />
              ) : (
                <Polyline
                  positions={[
                    [activeCoords.lat, activeCoords.lng],
                    [WAREHOUSE.lat, WAREHOUSE.lng]
                  ]}
                  pathOptions={{ color: '#ef4444', weight: 4, dashArray: '6, 6' }}
                />
              )
            )}

            {/* Polilínea de Ruta Unificada (Simulación Almacén->Destino o Ruta Vial en Vivo) */}
            <UnifiedRouteLayer positions={unifiedDriverRoute} />

            {/* Paradas de entrega */}
            {assignedOrders.filter(o => o.dest_lat && o.dest_lng).map((order, idx) => (
              <Marker
                key={order.id}
                position={[Number(order.dest_lat), Number(order.dest_lng)]}
                icon={stopIcon}
              >
                <Popup>
                  <div className="text-xs p-1">
                    <strong className="text-orange-700 block">{`Parada #${idx + 1}`}</strong>
                    <span className="text-slate-800 font-semibold block">{order.client_name}</span>
                    <span className="text-slate-500">{order.delivery_address}</span>
                    <span className={`mt-1 block font-bold ${order.status === 'DELIVERED' ? 'text-emerald-600' : 'text-amber-600'}`}>
                      {order.status}
                    </span>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      </div>

      {/* Selector de Pestañas: Mis Asignadas vs Bolsa de Libres */}
      <div className="flex items-center justify-between gap-2 p-1.5 bg-slate-200/70 rounded-2xl">
        <button
          onClick={() => setActiveTab('ASSIGNED')}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition ${activeTab === 'ASSIGNED'
            ? 'bg-white text-slate-900 shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
            }`}
        >
          <Inbox className="w-4 h-4" />
          <span>Mis Entregas ({assignedOrders.length})</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('POOL');
            loadData();
          }}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition ${activeTab === 'POOL'
            ? 'bg-white text-orange-700 shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
            }`}
        >
          <Layers className="w-4 h-4" />
          <span>Bolsa de Paquetes Libres ({availableOrders.length})</span>
        </button>
      </div>

      {/* Tab 1: Mis Entregas Asignadas */}
      {activeTab === 'ASSIGNED' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-slate-700">Tu Ruta de Paradas Programadas</span>
            <button
              onClick={loadData}
              className="flex items-center gap-1 text-xs text-orange-600 hover:underline font-semibold"
            >
              <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          </div>

          {assignedOrders.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center text-slate-500 text-sm space-y-2">
              <Package className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="font-semibold text-slate-800">No tienes entregas asignadas actualmente.</p>
              <p className="text-xs text-slate-400">
                Pasa a la pestaña "Bolsa de Paquetes Libres" para tomar pedidos pendientes.
              </p>
            </div>
          ) : (
            assignedOrders.map((order) => (
              <div
                key={order.id}
                className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-md border border-orange-200/60">
                    {order.tracking_number}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${order.status === 'DELIVERED'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : order.status === 'IN_TRANSIT'
                        ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                  >
                    {order.status === 'DELIVERED' ? 'Entregado' : order.status === 'IN_TRANSIT' ? 'En Ruta' : 'Asignado'}
                  </span>
                </div>

                <div>
                  <h3 className="font-bold text-slate-900 text-sm">{order.client_name}</h3>
                  <div className="flex items-start gap-1.5 text-xs text-slate-600 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>{order.delivery_address}</span>
                  </div>
                  {order.delivery_notes && (
                    <p className="text-[11px] text-slate-500 bg-slate-50 p-2 rounded-xl border border-slate-100 mt-2">
                      {order.delivery_notes}
                    </p>
                  )}
                </div>

                {order.client_phone && (
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <a href={`tel:${order.client_phone}`} className="hover:text-orange-600 font-semibold underline">
                      {order.client_phone}
                    </a>
                  </div>
                )}

                {/* Acciones de la parada */}
                {(() => {
                  const distMeters = (order.dest_lat && order.dest_lng)
                    ? getDistanceInMeters(activeCoords.lat, activeCoords.lng, order.dest_lat, order.dest_lng)
                    : null;
                  const isWithinGeofence = distMeters !== null && distMeters <= 100;

                  return (
                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const el = document.getElementById('driver-map-section');
                            if (el) el.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
                        >
                          <Navigation className="w-3.5 h-3.5 text-orange-600" />
                          <span>Ver en Mapa</span>
                        </button>

                        {distMeters !== null && (
                          isWithinGeofence ? (
                            <span className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                              <MapPin className="w-3 h-3 text-emerald-600" />
                              <span>En Rango ({distMeters}m)</span>
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-semibold">
                              <MapPin className="w-3 h-3 text-slate-400" />
                              <span>A {distMeters > 1000 ? `${(distMeters / 1000).toFixed(1)} km` : `${distMeters}m`}</span>
                            </span>
                          )
                        )}
                      </div>

                      {order.status !== 'DELIVERED' ? (
                        <div className="flex items-center gap-2">
                          {!simRunning && !simPreparing && !disputeWarning && !isWithinGeofence && order.dest_lat && order.dest_lng && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  startSimulation(order, { simulateDetour: false });
                                  const el = document.getElementById('driver-map-section');
                                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                                }}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 border border-orange-200 text-orange-700 text-xs font-semibold transition"
                                title="Simular desplazamiento paso a paso a esta entrega"
                              >
                                <Play className="w-3 h-3 text-orange-600" />
                                <span>Simular Ruta</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  startSimulation(order, { simulateDetour: true });
                                  const el = document.getElementById('driver-map-section');
                                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                                }}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-700 text-xs font-semibold transition"
                                title="Simular desvío y recálculo automático hacia esta entrega"
                              >
                                <Navigation className="w-3 h-3 text-amber-600" />
                                <span>Simular Desvío</span>
                              </button>
                            </>
                          )}

                          {order.status !== 'IN_TRANSIT' && (
                            <button
                              type="button"
                              onClick={() => handleStartDelivery(order.id)}
                              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-xs"
                            >
                              Iniciar Ruta
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              if (order.dest_lat && order.dest_lng && distMeters !== null && distMeters > 100) {
                                setGeofenceAlertOrder({
                                  ...order,
                                  distance: distMeters
                                });
                              } else {
                                setSelectedOrderForSignature(order);
                              }
                            }}
                            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-white text-xs font-bold transition shadow-xs ${
                              isWithinGeofence ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-700 hover:bg-slate-800'
                            }`}
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Firmar y Entregar</span>
                          </button>
                        </div>
                      ) : (
                        <span className="flex items-center gap-1.5 text-xs text-emerald-700 font-bold bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-200">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" />
                          <span>Completado</span>
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 2: Bolsa de Paquetes Libres */}
      {activeTab === 'POOL' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-slate-700">Paquetes Pendientes de Asignación</span>
            <span className="text-xs text-slate-400">Puedes tomar pedidos para añadirlos a tu turno</span>
          </div>

          {availableOrders.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center text-slate-500 text-sm space-y-2">
              <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto" />
              <p className="font-semibold text-slate-800">No hay paquetes libres pendientes.</p>
              <p className="text-xs text-slate-400">Todas las órdenes han sido asignadas a conductores.</p>
            </div>
          ) : (
            availableOrders.map((order) => (
              <div
                key={order.id}
                className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                      {order.tracking_number}
                    </span>
                    {order.resend_of_order_id && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-700 border border-orange-200">
                        REENVÍO
                      </span>
                    )}
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                    Pendiente
                  </span>
                </div>

                <div>
                  <h3 className="font-bold text-slate-900 text-sm">{order.client_name}</h3>
                  <div className="flex items-start gap-1.5 text-xs text-slate-600 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>{order.delivery_address}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-500">
                    Prioridad: <strong className="text-slate-800">{order.priority}</strong>
                  </span>
                  <button
                    onClick={() => handleClaimOrder(order.id)}
                    disabled={!isKycVerified}
                    title={!isKycVerified ? 'Requiere aprobación KYC del Administrador' : 'Tomar pedido para tu ruta'}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold shadow-xs transition ${
                      isKycVerified
                        ? 'bg-orange-600 hover:bg-orange-700 text-white'
                        : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {isKycVerified ? (
                      <>
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>Tomar Paquete</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>Requiere KYC Aprobado</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Signature Modal */}
      <SignaturePadModal
        isOpen={!!selectedOrderForSignature}
        order={selectedOrderForSignature}
        onClose={() => setSelectedOrderForSignature(null)}
        onSave={handleSaveSignature}
      />

      {/* Modal para que compañeros choferes aporten información sobre orden en disputa */}
      {tipModalOpen && peerDisputeAlert && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-6 shadow-2xl relative animate-in zoom-in-95 duration-150">
            <button
              onClick={() => setTipModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-700 p-1.5 rounded-full hover:bg-slate-100 transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 bg-amber-50 text-amber-600 rounded-2xl">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Aportar Información de Flota</h3>
                <p className="text-xs text-slate-500 font-mono">Guía: {peerDisputeAlert.tracking_number}</p>
              </div>
            </div>

            <form onSubmit={handleSubmitTip} className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Describe cualquier dato que ayude a la central a esclarecer la entrega (ej: si viste al chofer en la zona, si conoces al cliente o si viste la unidad aparcada).
              </p>

              <div>
                <textarea
                  required
                  rows={3}
                  value={tipText}
                  onChange={(e) => setTipText(e.target.value)}
                  placeholder="Escribe tu observación detallada aquí..."
                  className="w-full text-xs p-3 rounded-2xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setTipModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingTip}
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submittingTip ? 'Enviando...' : 'Enviar Aporte'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Advertencia de Geocerca (Bloqueo Anti-Fraude) */}
      {geofenceAlertOrder && createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 shrink-0">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-slate-900">Restricción de Geocerca Activa</h3>
                <p className="text-xs text-slate-500 mt-0.5">Control Anti-Fraude de Entrega Presencial</p>
              </div>
              <button
                onClick={() => setGeofenceAlertOrder(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Te encuentras a {geofenceAlertOrder.distance > 1000 ? `${(geofenceAlertOrder.distance / 1000).toFixed(1)} km` : `${geofenceAlertOrder.distance} metros`} del punto de entrega.</span>
              </p>
              <p className="text-amber-800 leading-relaxed">
                Por política de seguridad y auditoría de la plataforma, la firma y entrega digital solo puede completarse cuando el repartidor se encuentra a menos de <strong>100 metros</strong> del destino verificado del cliente.
              </p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200 space-y-1 text-xs">
              <div className="text-slate-500 text-[11px] font-semibold">Dirección de Destino:</div>
              <div className="font-bold text-slate-800">{geofenceAlertOrder.destination_address || 'Coordenadas registradas'}</div>
              <div className="text-slate-400 text-[11px]">Guía: {geofenceAlertOrder.tracking_number}</div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
              {!disputeWarning && (
                <button
                  type="button"
                  onClick={() => {
                    const orderToSim = geofenceAlertOrder;
                    setGeofenceAlertOrder(null);
                    startSimulation(orderToSim);
                    const el = document.getElementById('driver-map-section');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="w-full sm:flex-1 py-2.5 px-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition shadow-xs flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Simular Llegada al Destino</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setGeofenceAlertOrder(null)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal de Captura Biométrica y Cédula KYC para Conductores */}
      <KYCCaptureModal
        isOpen={!!kycModalMode}
        mode={kycModalMode || 'SELFIE'}
        onClose={() => setKycModalMode(null)}
        onCapture={(imgBase64) => {
          if (kycModalMode === 'SELFIE') {
            setKycUploadData((prev) => ({ ...prev, selfie: imgBase64 }));
          } else if (kycModalMode === 'DOCUMENT_FRONT') {
            setKycUploadData((prev) => ({ ...prev, docFront: imgBase64 }));
          } else if (kycModalMode === 'DOCUMENT_BACK') {
            setKycUploadData((prev) => ({ ...prev, docBack: imgBase64 }));
          }
          setKycModalMode(null);
        }}
      />

    </div>
  );
};
