const db = require('../config/db');

module.exports = (io) => {
  io.on('connection', (socket) => {
    console.log(`[Socket.io] Nuevo cliente conectado: ${socket.id}`);

    // Suscribirse al tracking de una orden específica (para clientes en tiempo real)
    socket.on('subscribe:order_tracking', (trackingNumber) => {
      const room = `tracking_${trackingNumber}`;
      socket.join(room);
      console.log(`[Socket.io] Cliente ${socket.id} suscrito a sala de orden: ${room}`);
    });

    socket.on('unsubscribe:order_tracking', (trackingNumber) => {
      const room = `tracking_${trackingNumber}`;
      socket.leave(room);
      console.log(`[Socket.io] Cliente ${socket.id} desuscrito de sala de orden: ${room}`);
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
