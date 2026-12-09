const db = require('../config/db');

// Estado en memoria de rutas activas transmitidas por conductores (para sincronizar Driver, Admin y Cliente)
const activeDriverRoutes = new Map();
// Registro de sockets activos por driver_id para detectar desconexión real
const onlineDriverSockets = new Map();

const WAREHOUSE = { lat: 10.0305, lng: -69.2635 };

const haversineMeters = (lat1, lon1, lat2, lon2) => {
  const R = 6371000;
  const toRad = (d) => (Number(d) * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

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

          // Propagar coordenadas en tiempo real a las salas de tracking de los clientes y evaluar cercanía <= 100m / llegada a almacén
          const activeOrdersRes = await db.query(
            `SELECT id, tracking_number, client_user_id, dest_lat, dest_lng, status, near_notified_at,
                    is_disputed, driver_arrived_warehouse_at, dispute_status
             FROM orders
             WHERE assigned_driver_id = $1 AND (status IN ('ASSIGNED', 'IN_TRANSIT') OR is_disputed = true)`,
            [data.driver_id]
          );
          for (const row of activeOrdersRes.rows) {
            if (row.status === 'ASSIGNED' || row.status === 'IN_TRANSIT') {
              io.to(`tracking_${row.tracking_number}`).emit('tracking:driver_coords', {
                driver_id: data.driver_id,
                lat: Number(data.lat),
                lng: Number(data.lng),
                timestamp: new Date().toISOString()
              });
            }

            if (
              row.status === 'IN_TRANSIT' &&
              !row.near_notified_at &&
              row.dest_lat != null &&
              row.dest_lng != null &&
              row.client_user_id
            ) {
              const distMeters = haversineMeters(data.lat, data.lng, row.dest_lat, row.dest_lng);
              if (distMeters <= 100) {
                const lockRes = await db.query(
                  `UPDATE orders SET near_notified_at = NOW() WHERE id = $1 AND near_notified_at IS NULL RETURNING id`,
                  [row.id]
                );
                if (lockRes.rows.length > 0) {
                  const notifRes = await db.query(
                    `INSERT INTO system_notifications (user_id, role_target, title, message, type, reference_id)
                     VALUES ($1, NULL, $2, $3, 'WARNING', $4)
                     RETURNING *`,
                    [
                      row.client_user_id,
                      `¡Repartidor a ${Math.max(1, Math.round(distMeters))}m!`,
                      `Tu repartidor de la guía ${row.tracking_number} está a menos de 100 metros. Mantente pendiente para recibir tu pedido.`,
                      row.tracking_number
                    ]
                  );
                  if (notifRes.rows[0]) {
                    io.emit('notification:new', notifRes.rows[0]);
                  }
                }
              }
            }

            // Guardar cada coordenada en el rastro forense de la orden en disputa para el Admin
            if (row.is_disputed) {
              await db.query(
                `UPDATE orders
                 SET dispute_trail = COALESCE(dispute_trail, '[]'::jsonb) || jsonb_build_array(
                   jsonb_build_object('lat', $1::numeric, 'lng', $2::numeric, 'recorded_at', NOW()::text)
                 )
                 WHERE id = $3`,
                [Number(data.lat), Number(data.lng), row.id]
              );
            }

            // Detección automática de llegada al Almacén Central (<= 120m) cuando tiene entrega disputada
            if (row.is_disputed && !row.driver_arrived_warehouse_at) {
              const distWh = haversineMeters(data.lat, data.lng, WAREHOUSE.lat, WAREHOUSE.lng);
              if (distWh <= 120) {
                const whLock = await db.query(
                  `UPDATE orders
                   SET driver_arrived_warehouse_at = NOW(),
                       dispute_status = 'DRIVER_AT_WAREHOUSE',
                       driver_return_ack = true,
                       driver_return_ack_at = COALESCE(driver_return_ack_at, NOW()),
                       updated_at = NOW()
                   WHERE id = $1 AND driver_arrived_warehouse_at IS NULL
                   RETURNING id`,
                  [row.id]
                );
                if (whLock.rows.length > 0) {
                  await db.query(
                    `INSERT INTO order_status_logs (order_id, previous_status, new_status, notes)
                     VALUES ($1, 'DISPUTED', 'DRIVER_AT_WAREHOUSE', $2)`,
                    [row.id, `El conductor llegó al Almacén Central (${Math.round(distWh)}m del depósito).`]
                  );
                  const whNotif = await db.query(
                    `INSERT INTO system_notifications (role_target, title, message, type, reference_id)
                     VALUES ('ADMIN', $1, $2, 'WARNING', $3)
                     RETURNING *`,
                    [
                      `Conductor en Almacén · ${row.tracking_number}`,
                      `El repartidor de la guía disputada ${row.tracking_number} llegó al Almacén Central. Ya puedes revisar el caso y resolver la entrega.`,
                      row.tracking_number
                    ]
                  );
                  if (whNotif.rows[0]) {
                    io.emit('notification:new', whNotif.rows[0]);
                  }
                  io.emit('dispute:driver_at_warehouse', {
                    order_id: row.id,
                    tracking_number: row.tracking_number,
                    arrived_at: new Date().toISOString()
                  });
                }
              }
            }
          }
        } catch (_) {}
      }
    });

    // Registro de presencia en línea del repartidor
    socket.on('driver:online', async (data) => {
      const dId = data?.driver_id;
      if (!dId) return;

      socket.data.driverId = dId;
      if (!onlineDriverSockets.has(dId)) {
        onlineDriverSockets.set(dId, new Set());
      }
      onlineDriverSockets.get(dId).add(socket.id);

      try {
        const drvRes = await db.query(`SELECT status FROM drivers WHERE id = $1`, [dId]);
        if (drvRes.rows[0]?.status === 'OFFLINE') {
          const inTransitRes = await db.query(
            `SELECT 1 FROM orders WHERE assigned_driver_id = $1 AND status = 'IN_TRANSIT' LIMIT 1`,
            [dId]
          );
          const restoredStatus = inTransitRes.rows.length > 0 ? 'ON_DELIVERY' : 'IDLE';
          await db.query(
            `UPDATE drivers SET status = $1, is_available = true, updated_at = NOW() WHERE id = $2`,
            [restoredStatus, dId]
          );
          io.emit('driver:status_updated', {
            driver_id: dId,
            status: restoredStatus,
            is_available: true
          });
        }
      } catch (_) {}
    });

    socket.on('disconnect', async () => {
      console.log(`[Socket.io] Cliente desconectado: ${socket.id}`);
      const dId = socket.data?.driverId;
      if (!dId) return;

      const sockSet = onlineDriverSockets.get(dId);
      if (sockSet) {
        sockSet.delete(socket.id);
        if (sockSet.size === 0) {
          onlineDriverSockets.delete(dId);
          try {
            await db.query(
              `UPDATE drivers SET status = 'OFFLINE', is_available = false, updated_at = NOW() WHERE id = $1`,
              [dId]
            );
            io.emit('driver:status_updated', {
              driver_id: dId,
              status: 'OFFLINE',
              is_available: false
            });
          } catch (_) {}
        }
      }
    });
  });
};
