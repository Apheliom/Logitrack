const db = require('../config/db');

// Estado en memoria de rutas activas transmitidas por conductores (para sincronizar Driver, Admin y Cliente)
const activeDriverRoutes = new Map();

module.exports = (io) => {
  io.on('connection', (socket) => {
    console.log(`[Socket.io] Nuevo cliente conectado: ${socket.id}`);

    // Enviar snapshot de rutas activas al conectar (útil para Admin al abrir tablero en vivo)
    if (activeDriverRoutes.size > 0) {
      socket.emit('telemetry:driver_routes_snapshot', Array.from(activeDriverRoutes.values()));
    }

    // Suscribirse al tracking de una orden específica (para clientes en tiempo real)
    socket.on('subscribe:order_tracking', async (trackingNumber) => {
      const room = `tracking_${trackingNumber}`;
      socket.join(room);
      console.log(`[Socket.io] Cliente ${socket.id} suscrito a sala de orden: ${room}`);

      try {
        const orderRes = await db.query(
          `SELECT assigned_driver_id FROM orders WHERE tracking_number = $1 LIMIT 1`,
          [String(trackingNumber).trim()]
        );
        const assignedDriverId = orderRes.rows[0]?.assigned_driver_id;
        if (assignedDriverId && activeDriverRoutes.has(assignedDriverId)) {
          const activeRoute = activeDriverRoutes.get(assignedDriverId);
          if (!activeRoute.tracking_number || activeRoute.tracking_number === String(trackingNumber).trim()) {
            socket.emit('tracking:driver_route', activeRoute);
          }
        }
      } catch (_) {}
    });

    socket.on('unsubscribe:order_tracking', (trackingNumber) => {
      const room = `tracking_${trackingNumber}`;
      socket.leave(room);
      console.log(`[Socket.io] Cliente ${socket.id} desuscrito de sala de orden: ${room}`);
    });

    // Sincronización de ruta exacta (vial/simulada) desde el terminal del repartidor hacia Admin y Cliente
    socket.on('driver:send_route', async (data) => {
      if (!data || !data.driver_id) return;

      const hasValidRoute = Array.isArray(data.route_path) && data.route_path.length > 1;
      const payload = {
        driver_id: data.driver_id,
        order_id: data.order_id || null,
        tracking_number: data.tracking_number || null,
        route_path: hasValidRoute ? data.route_path : [],
        updated_at: new Date().toISOString()
      };

      if (hasValidRoute) {
        activeDriverRoutes.set(data.driver_id, payload);
      } else {
        activeDriverRoutes.delete(data.driver_id);
      }

      io.emit('telemetry:driver_route', payload);

      if (payload.tracking_number) {
        io.to(`tracking_${payload.tracking_number}`).emit('tracking:driver_route', payload);
      } else {
        try {
          const activeOrdersRes = await db.query(
            `SELECT tracking_number FROM orders WHERE assigned_driver_id = $1 AND status IN ('ASSIGNED', 'IN_TRANSIT')`,
            [data.driver_id]
          );
          for (const row of activeOrdersRes.rows) {
            io.to(`tracking_${row.tracking_number}`).emit('tracking:driver_route', payload);
          }
        } catch (_) {}
      }
    });

    // Emisión directa de GPS desde el móvil del repartidor
    socket.on('driver:send_gps', async (data) => {
      // data: { driver_id, lat, lng, timestamp }
      io.emit('telemetry:driver_location', {
        ...data,
        received_at: new Date().toISOString()
      });

      if (data && data.driver_id && data.lat && data.lng) {
        try {
          await db.query(
            `UPDATE drivers 
             SET current_lat = $1, 
                 current_lng = $2, 
                 last_ping = NOW(),
                 recent_breadcrumbs = (
                   SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
                   FROM (
                     SELECT elem FROM (
                       SELECT jsonb_build_object('lat', $1::numeric, 'lng', $2::numeric, 'recorded_at', NOW()::text) AS elem
                       UNION ALL
                       SELECT jsonb_array_elements(COALESCE(recent_breadcrumbs, '[]'::jsonb)) AS elem
                     ) s
                     LIMIT 10
                   ) sub
                 )
             WHERE id = $3`,
            [data.lat, data.lng, data.driver_id]
          );
          await db.query(
            `INSERT INTO driver_location_history (driver_id, lat, lng) VALUES ($1, $2, $3)`,
            [data.driver_id, data.lat, data.lng]
          );

          // Propagar coordenadas en tiempo real a las salas de tracking de los clientes
          const activeOrdersRes = await db.query(
            `SELECT tracking_number FROM orders WHERE assigned_driver_id = $1 AND status IN ('ASSIGNED', 'IN_TRANSIT')`,
            [data.driver_id]
          );
          for (const row of activeOrdersRes.rows) {
            io.to(`tracking_${row.tracking_number}`).emit('tracking:driver_coords', {
              driver_id: data.driver_id,
              lat: Number(data.lat),
              lng: Number(data.lng),
              timestamp: new Date().toISOString()
            });
          }
        } catch (_) {}
      }
    });

    socket.on('disconnect', () => {
      console.log(`[Socket.io] Cliente desconectado: ${socket.id}`);
    });
  });
};
