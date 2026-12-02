import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { io } from 'socket.io-client';

const SocketContext = createContext(null);

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4000');

export const SocketProvider = ({ children }) => {
  const [isConnected, setIsConnected] = useState(false);
  const [socketInstance, setSocketInstance] = useState(null);
  const [driverLocations, setDriverLocations] = useState({});
  const [driverRoutes, setDriverRoutes] = useState({});
  const socketRef = useRef(null);

  useEffect(() => {
    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      reconnectionDelay: 2000
    });

    socketRef.current = socket;
    setSocketInstance(socket);

    socket.on('connect', () => {
      console.log('[WebSocket] Conectado al servidor de telemetría.');
      setIsConnected(true);
    });

    socket.on('disconnect', () => {
      console.log('[WebSocket] Desconectado del servidor de telemetría.');
      setIsConnected(false);
    });

    // Telemetría GPS en tiempo real de repartidores
    socket.on('telemetry:driver_location', (data) => {
      setDriverLocations((prev) => ({
        ...prev,
        [data.driver_id]: {
          lat: data.lat,
          lng: data.lng,
          lastPing: data.last_ping || new Date().toISOString(),
          status: data.status,
          name: data.driver_name
        }
      }));
    });

    // Snapshot inicial y actualizaciones en vivo de rutas activas por conductor
    socket.on('telemetry:driver_routes_snapshot', (routesList) => {
      if (!Array.isArray(routesList)) return;
      const mapped = {};
      for (const r of routesList) {
        if (r?.driver_id && Array.isArray(r.route_path) && r.route_path.length > 1) {
          mapped[r.driver_id] = r;
        }
      }
      setDriverRoutes((prev) => ({ ...prev, ...mapped }));
    });

    socket.on('telemetry:driver_route', (data) => {
      if (!data?.driver_id) return;
      setDriverRoutes((prev) => {
        const next = { ...prev };
        if (Array.isArray(data.route_path) && data.route_path.length > 1) {
          next[data.driver_id] = data;
        } else {
          delete next[data.driver_id];
        }
        return next;
      });
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const subscribeToOrder = (trackingNumber) => {
    if (socketRef.current) {
      socketRef.current.emit('subscribe:order_tracking', trackingNumber);
    }
  };

  const unsubscribeFromOrder = (trackingNumber) => {
    if (socketRef.current) {
      socketRef.current.emit('unsubscribe:order_tracking', trackingNumber);
    }
  };

  const sendDriverGPS = (gpsData) => {
    if (socketRef.current) {
      socketRef.current.emit('driver:send_gps', gpsData);
    }
  };

  const sendDriverRoute = (routeData) => {
    if (socketRef.current) {
      socketRef.current.emit('driver:send_route', routeData);
    }
  };

  return (
    <SocketContext.Provider
      value={{
        socket: socketInstance,
        isConnected,
        driverLocations,
        driverRoutes,
        subscribeToOrder,
        unsubscribeFromOrder,
        sendDriverGPS,
        sendDriverRoute
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket debe ser utilizado dentro de un SocketProvider');
  }
  return context;
};
