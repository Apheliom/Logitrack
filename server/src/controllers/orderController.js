const db = require('../config/db');

// Generador de número de tracking único
const generateTrackingNumber = () => {
  const prefix = 'TRK';
  const year = new Date().getFullYear();
  const randomPart = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${year}-${randomPart}`;
};

// Auto-reembolso de disputas que superen 24h sin retorno del conductor al almacén
const autoExpireOverdueDisputes = async (io) => {
  try {
    const expiredRes = await db.query(
      `UPDATE orders
       SET is_disputed = false,
           dispute_status = 'EXPIRED_REFUND',
           client_choice = 'REFUND',
           dispute_resolved_at = NOW(),
           dispute_resolution_notes = 'Reembolso automático aplicado por superar 24h sin retorno del conductor al almacén.',
           updated_at = NOW()
       WHERE is_disputed = true
         AND driver_arrived_warehouse_at IS NULL
         AND disputed_at IS NOT NULL
         AND disputed_at < NOW() - INTERVAL '24 hours'
       RETURNING id, tracking_number, client_user_id, client_name`
    );

    for (const ord of expiredRes.rows) {
      await db.query(
        `INSERT INTO order_status_logs (order_id, previous_status, new_status, notes)
         VALUES ($1, 'DISPUTED', 'EXPIRED_REFUND', $2)`,
        [ord.id, 'Plazo de 24h vencido sin llegada del conductor al almacén. Reembolso automático aplicado.']
      );
      if (ord.client_user_id) {
        const cNotif = await db.query(
          `INSERT INTO system_notifications (user_id, role_target, title, message, type, reference_id)
           VALUES ($1, NULL, $2, $3, 'SUCCESS', $4) RETURNING *`,
          [
            ord.client_user_id,
            `Reembolso Automático · ${ord.tracking_number}`,
            'El conductor no se presentó en 24h. Se aprobó tu reembolso automáticamente.',
            ord.tracking_number
          ]
        );
        if (io && cNotif.rows[0]) io.emit('notification:new', cNotif.rows[0]);
      }
    }
  } catch (e) {
    console.warn('[autoExpireOverdueDisputes]', e.message);
  }
};

const getAllOrders = async (req, res) => {
  try {
    await autoExpireOverdueDisputes(req.app.get('io'));
    const { status, driver_id, unassigned, limit = 50 } = req.query;
    let queryText = `
      SELECT o.*, 
             u.full_name AS driver_name,
             u.phone AS driver_phone,
             d.vehicle_type,
             d.license_plate,
             d.current_lat AS driver_lat,
             d.current_lng AS driver_lng
      FROM orders o
      LEFT JOIN drivers d ON o.assigned_driver_id = d.id
      LEFT JOIN users u ON d.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (status) {
      params.push(status);
      queryText += ` AND o.status = $${params.length}`;
    }

    if (driver_id) {
      params.push(driver_id);
      queryText += ` AND o.assigned_driver_id = $${params.length}`;
    }

    if (unassigned === 'true') {
      queryText += ` AND o.assigned_driver_id IS NULL AND o.status IN ('PENDING', 'ASSIGNED')`;
      if (req.user?.role === 'DRIVER') {
        let requesterDriverId = req.user.driver_id;
        if (!requesterDriverId) {
          const drv = await db.query('SELECT id FROM drivers WHERE user_id = $1', [req.user.id]);
          requesterDriverId = drv.rows[0]?.id || null;
        }
        if (requesterDriverId) {
          params.push(requesterDriverId);
          queryText += ` AND (o.excluded_driver_id IS NULL OR o.excluded_driver_id <> $${params.length})`;
        }
      }
    }

    queryText += ` ORDER BY o.created_at DESC LIMIT $${params.length + 1}`;
    params.push(parseInt(limit, 10));

    const result = await db.query(queryText, params);
    return res.status(200).json({
      success: true,
      count: result.rows.length,
      orders: result.rows
    });
  } catch (err) {
    console.error('[OrderController.getAllOrders Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al listar las órdenes de entrega.',
      error: err.message
    });
  }
};

const createOrder = async (req, res) => {
  try {
    const {
      client_name,
      client_phone,
      delivery_address,
      dest_lat,
      dest_lng,
      priority = 'NORMAL',
      delivery_notes,
      assigned_driver_id,
      total_amount = 0.00,
      order_items = []
    } = req.body;

    if (!client_name || !delivery_address || dest_lat === undefined || dest_lng === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Nombre de cliente, dirección de entrega y coordenadas (lat, lng) son obligatorias.'
      });
    }

    const trackingNumber = generateTrackingNumber();
    const initialStatus = assigned_driver_id ? 'ASSIGNED' : 'PENDING';

    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');

      const result = await client.query(
        `INSERT INTO orders 
         (tracking_number, client_user_id, client_name, client_phone, delivery_address, dest_lat, dest_lng, priority, status, assigned_driver_id, delivery_notes, total_amount, order_items)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING *`,
        [
          trackingNumber,
          req.user ? req.user.id : null,
          client_name,
          client_phone || null,
          delivery_address,
          dest_lat,
          dest_lng,
          priority,
          initialStatus,
          assigned_driver_id || null,
          delivery_notes || null,
          Number(total_amount) || 0.00,
          JSON.stringify(order_items || [])
        ]
      );

      const newOrder = result.rows[0];

      // Insertar ítems normalizados en order_items_detail (3FN) y descontar stock en inventario
      let stockChanged = false;
      if (Array.isArray(order_items) && order_items.length > 0) {
        for (const item of order_items) {
          const qty = Math.max(1, parseInt(item.quantity, 10) || 1);
          const unitPrice = Math.max(0, Number(item.price) || 0);
          const prodId = item.id ? String(item.id) : null;
          let validProductId = null;

          if (prodId) {
            const pCheck = await client.query(
              'SELECT id, name, stock, is_active FROM products WHERE id = $1 FOR UPDATE',
              [prodId]
            );
            if (pCheck.rows.length > 0) {
              const prod = pCheck.rows[0];
              if (!prod.is_active) {
                const e = new Error(`El producto "${prod.name}" ya no está disponible en el catálogo.`);
                e.statusCode = 409;
                throw e;
              }
              if (prod.stock < qty) {
                const e = new Error(`Stock insuficiente para "${prod.name}". Disponible: ${prod.stock}, solicitado: ${qty}.`);
                e.statusCode = 409;
                throw e;
              }

              const newStock = prod.stock - qty;
              await client.query(
                'UPDATE products SET stock = $1, updated_at = NOW() WHERE id = $2',
                [newStock, prod.id]
              );
              await client.query(
                `INSERT INTO inventory_movements
                  (product_id, product_name, movement_type, quantity_delta, previous_stock, new_stock, order_id, actor_user_id, notes)
                 VALUES ($1, $2, 'OUT_SALE', $3, $4, $5, $6, $7, $8)`,
                [
                  prod.id,
                  prod.name,
                  -qty,
                  prod.stock,
                  newStock,
                  newOrder.id,
                  req.user ? req.user.id : null,
                  `Venta automática en orden ${newOrder.tracking_number}`
                ]
              );
              validProductId = prod.id;
              stockChanged = true;
            }
          }

          await client.query(
            `INSERT INTO order_items_detail (order_id, product_id, product_name, unit_price, quantity)
             VALUES ($1, $2, $3, $4, $5)`,
            [newOrder.id, validProductId, item.name || prodId || 'Producto', unitPrice, qty]
          );
        }

        // Vaciar carrito persistente del usuario al completar compra desde tienda
        if (req.user && req.user.id && req.body.from_cart !== false) {
          await client.query('DELETE FROM cart_items WHERE user_id = $1', [req.user.id]);
        }
      }

      // Registrar auditoría de creación
      await client.query(
        `INSERT INTO order_status_logs (order_id, previous_status, new_status, changed_by, notes)
         VALUES ($1, NULL, $2, $3, $4)`,
        [newOrder.id, initialStatus, req.user ? req.user.id : null, 'Orden creada en el sistema.']
      );

      // Notificar al administrador/vendedor sobre nueva compra
      const createdNotifs = [];
      const adminOrderNotif = await client.query(
        `INSERT INTO system_notifications (role_target, title, message, type, reference_id)
         VALUES ('ADMIN', $1, $2, 'INFO', $3)
         RETURNING *`,
        [
          `Nueva Compra · ${newOrder.tracking_number}`,
          `${newOrder.client_name} realizó un pedido por $${Number(newOrder.total_amount || 0).toFixed(2)} USD.`,
          newOrder.tracking_number
        ]
      );
      if (adminOrderNotif.rows[0]) createdNotifs.push(adminOrderNotif.rows[0]);

      await client.query('COMMIT');

      // Notificar vía Socket.io si la instancia global está disponible
      if (req.app.get('io')) {
        req.app.get('io').emit('order:created', newOrder);
        for (const n of createdNotifs) {
          req.app.get('io').emit('notification:new', n);
        }
        if (stockChanged) {
          req.app.get('io').emit('catalog:updated', { action: 'stock_deducted', orderId: newOrder.id });
        }
      }

      return res.status(201).json({
        success: true,
        message: 'Orden creada exitosamente.',
        order: newOrder
      });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('[OrderController.createOrder Error]', err);
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.statusCode ? err.message : 'Error al registrar la orden de entrega.',
      error: err.message
    });
  }
};

const updateOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, signature_data, delivery_notes, assigned_driver_id } = req.body;

    const validStatuses = ['PENDING', 'ASSIGNED', 'IN_TRANSIT', 'DELIVERED', 'FAILED'];
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Estado inválido. Opciones válidas: ${validStatuses.join(', ')}`
      });
    }

    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');

      // Obtener estado anterior
      const currentOrderResult = await client.query('SELECT * FROM orders WHERE id = $1', [id]);
      if (currentOrderResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ success: false, message: 'Orden no encontrada.' });
      }

      const currentOrder = currentOrderResult.rows[0];
      const previousStatus = currentOrder.status;
      const newStatus = status || previousStatus;

      let deliveredAt = currentOrder.delivered_at;
      if (newStatus === 'DELIVERED' && !deliveredAt) {
        deliveredAt = new Date();
      }

      const updateResult = await client.query(
        `UPDATE orders
         SET status = $1,
             signature_data = COALESCE($2, signature_data),
             delivery_notes = COALESCE($3, delivery_notes),
             assigned_driver_id = COALESCE($4, assigned_driver_id),
             delivered_at = $5,
             updated_at = NOW()
         WHERE id = $6
         RETURNING *`,
        [
          newStatus,
          signature_data || null,
          delivery_notes || null,
          assigned_driver_id || currentOrder.assigned_driver_id,
          deliveredAt,
          id
        ]
      );

      const rawOrder = updateResult.rows[0];

      // Recuperar orden enriquecida con información del conductor asignado
      const enrichedRes = await client.query(
        `SELECT o.*,
                d.id AS driver_id,
                u.full_name AS driver_name,
                u.phone AS driver_phone,
                d.vehicle_type,
                d.license_plate,
                d.current_lat AS driver_lat,
                d.current_lng AS driver_lng
         FROM orders o
         LEFT JOIN drivers d ON o.assigned_driver_id = d.id
         LEFT JOIN users u ON d.user_id = u.id
         WHERE o.id = $1`,
        [id]
      );
      const updatedOrder = enrichedRes.rows[0] || rawOrder;

      // Registrar auditoría si hubo cambio de estado
      if (previousStatus !== newStatus) {
        await client.query(
          `INSERT INTO order_status_logs (order_id, previous_status, new_status, changed_by, notes)
           VALUES ($1, $2, $3, $4, $5)`,
          [id, previousStatus, newStatus, req.user ? req.user.id : null, delivery_notes || `Cambio de estado a ${newStatus}`]
        );
      }

      // Sincronizar estado operativo automático del repartidor
      let driverStatusSync = null;
      if (updatedOrder.assigned_driver_id) {
        if (newStatus === 'IN_TRANSIT') {
          const drvRes = await client.query(
            `UPDATE drivers
             SET status = 'ON_DELIVERY', is_available = true, updated_at = NOW()
             WHERE id = $1
             RETURNING id, status, is_available`,
            [updatedOrder.assigned_driver_id]
          );
          driverStatusSync = drvRes.rows[0] || null;
        } else if (newStatus === 'DELIVERED') {
          const remRes = await client.query(
            `SELECT COUNT(*)::int AS pending_count
             FROM orders
             WHERE assigned_driver_id = $1 AND status IN ('ASSIGNED', 'IN_TRANSIT')`,
            [updatedOrder.assigned_driver_id]
          );
          if ((remRes.rows[0]?.pending_count || 0) === 0) {
            const drvRes = await client.query(
              `UPDATE drivers
               SET status = 'IDLE', is_available = true, updated_at = NOW()
               WHERE id = $1 AND status <> 'OFFLINE'
               RETURNING id, status, is_available`,
              [updatedOrder.assigned_driver_id]
            );
            driverStatusSync = drvRes.rows[0] || null;
          }
        }
      }

      const emittedNotifs = [];
      if (newStatus !== currentOrder.status) {
        if (newStatus === 'ASSIGNED' && updatedOrder.client_user_id) {
          const r = await client.query(
            `INSERT INTO system_notifications (user_id, role_target, title, message, type, reference_id)
             VALUES ($1, NULL, $2, $3, 'INFO', $4) RETURNING *`,
            [
              updatedOrder.client_user_id,
              `Repartidor Asignado · ${updatedOrder.tracking_number}`,
              'Tu pedido ya tiene un operador asignado y pronto saldrá a ruta.',
              updatedOrder.tracking_number
            ]
          );
          if (r.rows[0]) emittedNotifs.push(r.rows[0]);
        } else if (newStatus === 'IN_TRANSIT' && updatedOrder.client_user_id) {
          const r = await client.query(
            `INSERT INTO system_notifications (user_id, role_target, title, message, type, reference_id)
             VALUES ($1, NULL, $2, $3, 'INFO', $4) RETURNING *`,
            [
              updatedOrder.client_user_id,
              `Pedido en Camino · ${updatedOrder.tracking_number}`,
              'Tu repartidor inició el recorrido hacia tu dirección. Puedes seguirlo en tiempo real.',
              updatedOrder.tracking_number
            ]
          );
          if (r.rows[0]) emittedNotifs.push(r.rows[0]);
        } else if (newStatus === 'DELIVERED') {
          const adminNotif = await client.query(
            `INSERT INTO system_notifications (role_target, title, message, type, reference_id)
             VALUES ('ADMIN', $1, $2, 'SUCCESS', $3) RETURNING *`,
            [
              `Entrega Completada · ${updatedOrder.tracking_number}`,
              `El pedido de ${updatedOrder.client_name} fue entregado y confirmado con firma digital.`,
              updatedOrder.tracking_number
            ]
          );
          if (adminNotif.rows[0]) emittedNotifs.push(adminNotif.rows[0]);

          if (updatedOrder.client_user_id) {
            const clientNotif = await client.query(
              `INSERT INTO system_notifications (user_id, role_target, title, message, type, reference_id)
               VALUES ($1, NULL, $2, $3, 'SUCCESS', $4) RETURNING *`,
              [
                updatedOrder.client_user_id,
                `¡Pedido Entregado! · ${updatedOrder.tracking_number}`,
                'Tu compra fue entregada con éxito. Ya puedes calificar tus productos en Mis Compras.',
                updatedOrder.tracking_number
              ]
            );
            if (clientNotif.rows[0]) emittedNotifs.push(clientNotif.rows[0]);
          }
        } else if (newStatus === 'FAILED') {
          const failAdmin = await client.query(
            `INSERT INTO system_notifications (role_target, title, message, type, reference_id)
             VALUES ('ADMIN', $1, $2, 'WARNING', $3) RETURNING *`,
            [
              `Entrega Fallida · ${updatedOrder.tracking_number}`,
              `Se reportó una incidencia en la entrega de ${updatedOrder.client_name}.`,
              updatedOrder.tracking_number
            ]
          );
          if (failAdmin.rows[0]) emittedNotifs.push(failAdmin.rows[0]);
          if (updatedOrder.client_user_id) {
            const failClient = await client.query(
              `INSERT INTO system_notifications (user_id, role_target, title, message, type, reference_id)
               VALUES ($1, NULL, $2, $3, 'WARNING', $4) RETURNING *`,
              [
                updatedOrder.client_user_id,
                `Incidencia en Entrega · ${updatedOrder.tracking_number}`,
                'No pudimos completar tu entrega. Revisa el detalle en Mis Compras.',
                updatedOrder.tracking_number
              ]
            );
            if (failClient.rows[0]) emittedNotifs.push(failClient.rows[0]);
          }
        }
      }

      await client.query('COMMIT');

      // Notificar vía Socket.io
      if (req.app.get('io')) {
        req.app.get('io').emit('order:updated', updatedOrder);
        req.app.get('io').to(`tracking_${updatedOrder.tracking_number}`).emit('tracking:order_update', updatedOrder);
        for (const n of emittedNotifs) {
          req.app.get('io').emit('notification:new', n);
        }
        if (driverStatusSync) {
          req.app.get('io').emit('driver:status_updated', {
            driver_id: driverStatusSync.id,
            status: driverStatusSync.status,
            is_available: driverStatusSync.is_available
          });
        }
      }

      return res.status(200).json({
        success: true,
        message: 'Estado de la orden actualizado exitosamente.',
        order: updatedOrder
      });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('[OrderController.updateOrderStatus Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al actualizar el estado de la orden.',
      error: err.message
    });
  }
};

const getOrderByTracking = async (req, res) => {
  try {
    const { trackingNumber } = req.params;

    const result = await db.query(
      `SELECT o.id, o.tracking_number, o.client_name, o.delivery_address,
              o.dest_lat, o.dest_lng, o.priority, o.status, o.created_at, o.delivered_at,
              o.signature_data, o.assigned_driver_id,
              o.client_confirmed_received, o.client_recipient_relationship,
              o.client_rating, o.client_feedback, o.client_feedback_at,
              d.id AS driver_id,
              u.full_name AS driver_name,
              u.phone AS driver_phone,
              d.vehicle_type,
              d.license_plate,
              d.current_lat AS driver_lat,
              d.current_lng AS driver_lng,
              d.last_ping AS driver_last_ping
       FROM orders o
       LEFT JOIN drivers d ON o.assigned_driver_id = d.id
       LEFT JOIN users u ON d.user_id = u.id
       WHERE o.tracking_number = $1`,
      [trackingNumber.trim()]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No se encontró ningún paquete asociado a este código de rastreo.'
      });
    }

    const order = result.rows[0];

    // Obtener historial de auditoría
    const logsResult = await db.query(
      `SELECT previous_status, new_status, notes, created_at
       FROM order_status_logs
       WHERE order_id = $1
       ORDER BY created_at ASC`,
      [order.id]
    );

    return res.status(200).json({
      success: true,
      order,
      history: logsResult.rows
    });
  } catch (err) {
    console.error('[OrderController.getOrderByTracking Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al consultar la orden de entrega.',
      error: err.message
    });
  }
};

const claimOrder = async (req, res) => {
  try {
    const { id } = req.params;

    // Verificar perfil y aprobación KYC obligatoria del repartidor
    const driverRes = await db.query(
      'SELECT id, kyc_status FROM drivers WHERE user_id = $1',
      [req.user.id]
    );

    let driverId = req.user.driver_id;
    let driverKycStatus = null;

    if (driverRes.rows.length > 0) {
      driverId = driverRes.rows[0].id;
      driverKycStatus = driverRes.rows[0].kyc_status;
    } else if (driverId) {
      const fallbackRes = await db.query('SELECT kyc_status FROM drivers WHERE id = $1', [driverId]);
      driverKycStatus = fallbackRes.rows[0]?.kyc_status || 'UNVERIFIED';
    } else {
      return res.status(403).json({
        success: false,
        message: 'No se encontró un perfil de repartidor activo para esta cuenta.'
      });
    }

    if (driverKycStatus !== 'VERIFIED') {
      const reasonMsg =
        driverKycStatus === 'PENDING'
          ? 'Tu verificación KYC (Cédula y Selfie) está pendiente de aprobación por Despacho Central. No puedes tomar pedidos hasta ser certificado.'
          : driverKycStatus === 'REJECTED'
            ? 'Tu verificación KYC fue rechazada. Reenvía tu documentación para que Despacho Central habilite tu cuenta.'
            : 'Debes completar y aprobar tu verificación biométrica KYC con Despacho Central antes de tomar pedidos.';
      return res.status(403).json({
        success: false,
        kyc_status: driverKycStatus,
        message: reasonMsg
      });
    }

    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');

      const checkRes = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [id]);
      if (checkRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ success: false, message: 'Orden no encontrada.' });
      }

      const order = checkRes.rows[0];
      if (order.excluded_driver_id && String(order.excluded_driver_id) === String(driverId)) {
        await client.query('ROLLBACK');
        return res.status(403).json({
          success: false,
          message: 'No puedes tomar esta orden de reenvío porque fuiste el conductor asignado en el envío original.'
        });
      }
      if (order.assigned_driver_id && order.status !== 'PENDING') {
        await client.query('ROLLBACK');
        return res.status(400).json({
          success: false,
          message: 'Esta orden ya fue tomada por otro repartidor.'
        });
      }

      const updateRes = await client.query(
        `UPDATE orders
         SET assigned_driver_id = $1,
             status = 'ASSIGNED',
             updated_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [driverId, id]
      );

      const rawUpdated = updateRes.rows[0];

      // Recuperar orden enriquecida con información del conductor asignado
      const enrichedRes = await client.query(
        `SELECT o.*,
                d.id AS driver_id,
                u.full_name AS driver_name,
                u.phone AS driver_phone,
                d.vehicle_type,
                d.license_plate,
                d.current_lat AS driver_lat,
                d.current_lng AS driver_lng
         FROM orders o
         LEFT JOIN drivers d ON o.assigned_driver_id = d.id
         LEFT JOIN users u ON d.user_id = u.id
         WHERE o.id = $1`,
        [id]
      );
      const updated = enrichedRes.rows[0] || rawUpdated;

      await client.query(
        `INSERT INTO order_status_logs (order_id, previous_status, new_status, changed_by, notes)
         VALUES ($1, $2, 'ASSIGNED', $3, 'Orden reclamada voluntariamente por repartidor desde terminal móvil.')`,
        [id, order.status, req.user.id]
      );

      await client.query('COMMIT');

      if (req.app.get('io')) {
        req.app.get('io').emit('order:updated', updated);
        req.app.get('io').to(`tracking_${updated.tracking_number}`).emit('tracking:order_update', updated);
      }

      return res.status(200).json({
        success: true,
        message: 'Orden tomada y asignada exitosamente a tu ruta.',
        order: updated
      });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('[OrderController.claimOrder Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al tomar la orden.',
      error: err.message
    });
  }
};

const getMyOrders = async (req, res) => {
  try {
    await autoExpireOverdueDisputes(req.app.get('io'));
    const userId = req.user.id;
    const userPhone = req.user.phone || '';
    const userName = req.user.full_name || '';

    // Buscar pedidos vinculados directamente por client_user_id o coincidencia de contacto
    const result = await db.query(
      `SELECT o.*, 
              u.full_name AS driver_name,
              u.phone AS driver_phone,
              d.vehicle_type,
              d.license_plate,
              d.current_lat AS driver_lat,
              d.current_lng AS driver_lng
       FROM orders o
       LEFT JOIN drivers d ON o.assigned_driver_id = d.id
       LEFT JOIN users u ON d.user_id = u.id
       WHERE o.client_user_id = $1 OR o.client_phone = $2 OR o.client_name ILIKE $3
       ORDER BY o.created_at DESC
       LIMIT 30`,
      [userId, userPhone, `%${userName}%`]
    );

    return res.status(200).json({
      success: true,
      orders: result.rows
    });
  } catch (err) {
    console.error('[OrderController.getMyOrders Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al recuperar tus compras.',
      error: err.message
    });
  }
};

const getAnalyticsAndAudit = async (req, res) => {
  try {
    // 1. Métricas de órdenes y Satisfacción del Cliente (100% dinámicas de PostgreSQL)
    const ordersRes = await db.query(`
      SELECT 
        COUNT(*)::int AS total_orders,
        COUNT(CASE WHEN status = 'DELIVERED' THEN 1 END)::int AS delivered_count,
        COUNT(CASE WHEN status = 'IN_TRANSIT' THEN 1 END)::int AS transit_count,
        COUNT(CASE WHEN status = 'PENDING' THEN 1 END)::int AS pending_count,
        COALESCE(ROUND(AVG(client_rating), 1), 0.0)::float AS avg_rating,
        COUNT(CASE WHEN client_confirmed_received = true THEN 1 END)::int AS confirmed_by_client_count,
        COALESCE(SUM(total_amount), 0.0)::float AS total_revenue,
        COALESCE(ROUND(AVG(CASE WHEN delivered_at IS NOT NULL THEN EXTRACT(EPOCH FROM (delivered_at - created_at))/60 END), 1), 0.0)::float AS avg_delivery_time_minutes
      FROM orders
    `);

    // 2. Bitácora de Auditoría real
    const auditRes = await db.query(`
      SELECT l.id, l.order_id, l.previous_status, l.new_status, l.notes, l.created_at,
             o.tracking_number, o.client_name, o.client_rating, o.client_confirmed_received,
             u.full_name AS user_name, u.role AS user_role
      FROM order_status_logs l
      LEFT JOIN orders o ON l.order_id = o.id
      LEFT JOIN users u ON l.changed_by = u.id
      ORDER BY l.created_at DESC
      LIMIT 40
    `);

    // 3. Ranking de Productos Más Vendidos (calculado desde order_items en orders)
    let topProducts = [];
    try {
      const productsRes = await db.query(`
        SELECT 
          item->>'name' AS name,
          COALESCE(item->>'category', 'General') AS category,
          SUM(COALESCE((item->>'quantity')::int, 1))::int AS units,
          ROUND(SUM(COALESCE((item->>'price')::numeric * COALESCE((item->>'quantity')::int, 1), 0.00)), 2)::float AS revenue
        FROM orders o,
        jsonb_array_elements(CASE WHEN jsonb_typeof(o.order_items) = 'array' THEN o.order_items ELSE '[]'::jsonb END) AS item
        GROUP BY item->>'name', item->>'category'
        ORDER BY units DESC, revenue DESC
        LIMIT 10
      `);
      topProducts = productsRes.rows;
    } catch (pe) {
      topProducts = [];
    }

    const stats = ordersRes.rows[0];
    const totalOrders = stats.total_orders || 0;
    const deliveredCount = stats.delivered_count || 0;
    const onTimeRatePercentage = totalOrders > 0
      ? Number(((deliveredCount / totalOrders) * 100).toFixed(1))
      : 0.0;

    return res.status(200).json({
      success: true,
      metrics: {
        totalOrders,
        deliveredCount,
        transitCount: stats.transit_count || 0,
        pendingCount: stats.pending_count || 0,
        totalRevenue: stats.total_revenue || 0.0,
        avgDeliveryTimeMinutes: stats.avg_delivery_time_minutes || 0.0,
        onTimeRatePercentage,
        avgRating: stats.avg_rating || 0.0,
        confirmedByClientCount: stats.confirmed_by_client_count || 0
      },
      topProducts,
      auditLogs: auditRes.rows
    });
  } catch (err) {
    console.error('[OrderController.getAnalyticsAndAudit Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al consultar analítica y auditoría.',
      error: err.message
    });
  }
};

// Confirmación de entrega por parte del cliente, calificación, comentario y alerta de disputa/fraude
const submitOrderFeedback = async (req, res) => {
  try {
    const { trackingNumber } = req.params;
    const { confirmed_by_client, relationship, rating, feedback } = req.body;

    const parsedRating = rating ? parseInt(rating, 10) : null;
    if (parsedRating && (parsedRating < 1 || parsedRating > 5)) {
      return res.status(400).json({
        success: false,
        message: 'La calificación debe ser un valor entero entre 1 y 5.'
      });
    }

    const isDispute = (confirmed_by_client === false && relationship === 'NOT_RECEIVED') || relationship === 'NOT_RECEIVED';

    // Si es disputa (el cliente afirma no haber firmado ni recibido), capturar telemetría y migas de pan del chofer
    let driverGps = { lat: null, lng: null, full_name: 'Conductor', phone: null, driver_id: null };
    let disputeTrail = [];

    const orderInfo = await db.query(
      `SELECT o.id, o.assigned_driver_id, o.client_name, o.client_phone, o.dest_lat, o.dest_lng,
              d.current_lat, d.current_lng, u.full_name AS driver_name, u.phone AS driver_phone
       FROM orders o
       LEFT JOIN drivers d ON o.assigned_driver_id = d.id
       LEFT JOIN users u ON d.user_id = u.id
       WHERE o.tracking_number = $1`,
      [trackingNumber.trim()]
    );

    if (orderInfo.rows.length > 0) {
      const row = orderInfo.rows[0];
      driverGps = {
        driver_id: row.assigned_driver_id,
        lat: row.current_lat,
        lng: row.current_lng,
        full_name: row.driver_name || 'Conductor',
        phone: row.driver_phone,
        client_name: row.client_name,
        client_phone: row.client_phone,
        dest_lat: row.dest_lat,
        dest_lng: row.dest_lng
      };

      if (isDispute && row.assigned_driver_id) {
        try {
          const trailRes = await db.query(
            `SELECT lat, lng, recorded_at
             FROM driver_location_history
             WHERE driver_id = $1
             ORDER BY recorded_at DESC
             LIMIT 30`,
            [row.assigned_driver_id]
          );
          disputeTrail = trailRes.rows.reverse();
          if (disputeTrail.length === 0 && row.current_lat && row.current_lng) {
            disputeTrail = [{ lat: row.current_lat, lng: row.current_lng, recorded_at: new Date().toISOString() }];
          }
        } catch (_) {}
      }
    }

    const result = await db.query(
      `UPDATE orders
       SET client_confirmed_received = $1,
           client_recipient_relationship = $2,
           client_rating = $3,
           client_feedback = $4,
           client_feedback_at = NOW(),
           is_disputed = $5,
           dispute_status = CASE
             WHEN $5 THEN 'OPEN'
             WHEN dispute_status = 'OPEN' THEN 'NONE'
             ELSE COALESCE(dispute_status, 'NONE')
           END,
           dispute_reason = $6,
           dispute_lat = $7,
           dispute_lng = $8,
           disputed_at = CASE WHEN $5 THEN NOW() ELSE disputed_at END,
           dispute_trail = CASE WHEN $5 THEN $9::jsonb ELSE dispute_trail END,
           driver_arrived_warehouse_at = CASE WHEN $5 THEN NULL ELSE driver_arrived_warehouse_at END,
           dispute_proof_image = CASE WHEN $5 THEN NULL ELSE dispute_proof_image END,
           dispute_resolution_notes = CASE WHEN $5 THEN NULL ELSE dispute_resolution_notes END,
           client_choice = CASE WHEN $5 THEN NULL ELSE client_choice END,
           dispute_resolved_at = CASE WHEN $5 THEN NULL ELSE dispute_resolved_at END,
           updated_at = NOW()
       WHERE tracking_number = $10
       RETURNING id, tracking_number, status, client_confirmed_received, client_recipient_relationship,
                 client_rating, client_feedback, client_feedback_at, is_disputed, dispute_status, dispute_reason,
                 dispute_lat, dispute_lng, disputed_at, dispute_trail, driver_return_ack`,
      [
        !isDispute && confirmed_by_client !== undefined ? Boolean(confirmed_by_client) : !isDispute,
        relationship || 'SELF',
        parsedRating,
        feedback ? feedback.trim() : null,
        isDispute,
        isDispute ? (feedback ? feedback.trim() : 'Cliente desconoce la entrega física y declara no haber firmado.') : null,
        isDispute ? driverGps.lat : null,
        isDispute ? driverGps.lng : null,
        JSON.stringify(disputeTrail),
        trackingNumber.trim()
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No se encontró la orden especificada.'
      });
    }

    const updatedOrder = result.rows[0];

    // Registrar evento de auditoría forense si hay disputa por firma no reconocida
    if (isDispute) {
      await db.query(
        `INSERT INTO order_status_logs (order_id, previous_status, new_status, notes)
         VALUES ($1, 'DELIVERED', 'DISPUTED', $2)`,
        [
          updatedOrder.id,
          `ALERTA FORENSE CRÍTICA: Cliente reporta NO haber recibido el paquete y no reconoce la firma. Coordenadas GPS del conductor registradas: (${driverGps.lat}, ${driverGps.lng}). Conductor: ${driverGps.full_name} (${driverGps.phone}). Puntos de trayectoria capturados: ${disputeTrail.length}.`
        ]
      );

      // Crear notificación persistente en el sistema
      try {
        const notifRes = await db.query(
          `INSERT INTO system_notifications (role_target, title, message, type, reference_id)
           VALUES ('ALL', $1, $2, 'DISPUTE', $3)
           RETURNING *`,
          [
            `¡Alerta Roja! Guía ${updatedOrder.tracking_number} Disputada`,
            `El cliente ${driverGps.client_name} desconoce la entrega y firma. Chofer: ${driverGps.full_name}. Se requiere retorno inmediato al almacén central.`,
            updatedOrder.tracking_number
          ]
        );
        if (req.app.get('io') && notifRes.rows.length > 0) {
          req.app.get('io').emit('notification:new', notifRes.rows[0]);
        }
      } catch (_) {}
    }

    // Transmitir vía Socket.io para actualización instantánea
    if (req.app.get('io')) {
      req.app.get('io').to(`tracking_${updatedOrder.tracking_number}`).emit('tracking:order_update', updatedOrder);
      req.app.get('io').emit('order:feedback_submitted', updatedOrder);

      // Si hay alerta de entrega desconocida/falsificación de firma, emitir a despachadores y flota de conductores
      if (isDispute) {
        req.app.get('io').emit('alert:delivery_dispute', {
          order_id: updatedOrder.id,
          tracking_number: updatedOrder.tracking_number,
          client_name: driverGps.client_name,
          client_phone: driverGps.client_phone,
          driver_id: driverGps.driver_id,
          driver_name: driverGps.full_name,
          driver_phone: driverGps.phone,
          driver_lat: driverGps.lat,
          driver_lng: driverGps.lng,
          dest_lat: driverGps.dest_lat,
          dest_lng: driverGps.dest_lng,
          reason: updatedOrder.dispute_reason,
          disputed_at: updatedOrder.disputed_at || new Date().toISOString(),
          dispute_trail: disputeTrail
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: isDispute
        ? 'Alerta registrada. La central de despacho ha sido notificada de inmediato.'
        : 'Retroalimentación y confirmación registrada exitosamente.',
      order: updatedOrder
    });
  } catch (err) {
    console.error('[OrderController.submitOrderFeedback Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al registrar la confirmación del cliente.',
      error: err.message
    });
  }
};

// Estadísticas reales del catálogo express (Más Vendido / Recomendado basado en BD)
const getProductCatalogStats = async (req, res) => {
  try {
    const salesResult = await db.query(`
      SELECT item->>'id' AS product_id,
             item->>'name' AS product_name,
             SUM(COALESCE((item->>'quantity')::integer, 1)) AS total_sold
      FROM orders,
           jsonb_array_elements(order_items) AS item
      WHERE status <> 'FAILED'
      GROUP BY item->>'id', item->>'name'
      ORDER BY total_sold DESC
    `);

    const ratingResult = await db.query(`
      SELECT item->>'id' AS product_id,
             AVG(o.client_rating) AS avg_rating,
             COUNT(o.client_rating) AS review_count
      FROM orders o,
           jsonb_array_elements(o.order_items) AS item
      WHERE o.client_rating IS NOT NULL
      GROUP BY item->>'id'
      HAVING AVG(o.client_rating) >= 4.0
      ORDER BY avg_rating DESC, review_count DESC
    `);

    const topSelling = salesResult.rows.length > 0 && Number(salesResult.rows[0].total_sold) > 0
      ? salesResult.rows[0].product_id
      : null;

    let recommended = null;
    if (ratingResult.rows.length > 0) {
      recommended = ratingResult.rows[0].product_id;
    } else if (salesResult.rows.length > 1 && Number(salesResult.rows[1].total_sold) > 0) {
      recommended = salesResult.rows[1].product_id;
    }

    return res.status(200).json({
      success: true,
      stats: {
        topSellingId: topSelling,
        topSellingUnits: salesResult.rows[0] ? Number(salesResult.rows[0].total_sold) : 0,
        recommendedId: recommended,
        salesByProduct: salesResult.rows
      }
    });
  } catch (err) {
    console.error('[OrderController.getProductCatalogStats Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al consultar estadísticas de productos del catálogo.',
      error: err.message
    });
  }
};

// Aporte de información relevante por compañeros de flota sobre una entrega en disputa
const submitDisputePeerTip = async (req, res) => {
  try {
    const { id } = req.params;
    const { tip_text } = req.body;

    if (!tip_text || !tip_text.trim()) {
      return res.status(400).json({
        success: false,
        message: 'El texto del aporte o información es requerido.'
      });
    }

    // Identificar al chofer que aporta
    const driverRes = await db.query(
      `SELECT d.id AS driver_id, u.full_name
       FROM users u
       LEFT JOIN drivers d ON d.user_id = u.id
       WHERE u.id = $1`,
      [req.user.id]
    );

    const driverName = driverRes.rows[0]?.full_name || req.user.full_name || 'Conductor de Flota';
    const driverId = driverRes.rows[0]?.driver_id || null;

    const tipInsert = await db.query(
      `INSERT INTO dispute_peer_tips (order_id, driver_id, driver_name, tip_text)
       VALUES ($1, $2, $3, $4)
       RETURNING id, order_id, driver_id, driver_name, tip_text, created_at`,
      [id, driverId, driverName, tip_text.trim()]
    );

    const newTip = tipInsert.rows[0];

    // Registrar en bitácora inmutable
    await db.query(
      `INSERT INTO order_status_logs (order_id, previous_status, new_status, notes)
       VALUES ($1, 'DISPUTED', 'DISPUTED', $2)`,
      [
        id,
        `APORTE DE FLOTA RECIBIDO: ${driverName} aportó información relevante: "${tip_text.trim()}"`
      ]
    );

    // Notificar en tiempo real
    if (req.app.get('io')) {
      req.app.get('io').emit('dispute:tip_received', newTip);
      req.app.get('io').emit('notification:new', {
        id: newTip.id,
        title: 'Nuevo aporte de compañero sobre entrega',
        message: `${driverName}: "${tip_text.trim()}"`,
        type: 'ALERT',
        reference_id: id,
        created_at: newTip.created_at
      });
    }

    return res.status(201).json({
      success: true,
      message: 'Aporte registrado exitosamente en la bitácora de la orden.',
      tip: newTip
    });
  } catch (err) {
    console.error('[OrderController.submitDisputePeerTip Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al registrar aporte sobre la disputa.',
      error: err.message
    });
  }
};

const getDisputePeerTips = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.query(
      `SELECT id, order_id, driver_id, driver_name, tip_text, created_at
       FROM dispute_peer_tips
       WHERE order_id = $1
       ORDER BY created_at DESC`,
      [id]
    );

    return res.status(200).json({
      success: true,
      tips: result.rows
    });
  } catch (err) {
    console.error('[OrderController.getDisputePeerTips Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al consultar aportes de flota.',
      error: err.message
    });
  }
};

// Confirmación de acuse de recibo y orden de retorno al Almacén Central por el chofer implicado
const acknowledgeReturnOrder = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `UPDATE orders
       SET driver_return_ack = true,
           driver_return_ack_at = NOW(),
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, tracking_number, driver_return_ack, driver_return_ack_at`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Orden no encontrada.'
      });
    }

    const orderAck = result.rows[0];

    // Registrar en bitácora
    await db.query(
      `INSERT INTO order_status_logs (order_id, previous_status, new_status, notes)
       VALUES ($1, 'DISPUTED', 'RETURNING_TO_BASE', $2)`,
      [
        id,
        `ACUSE DE RECIBO DEL CONDUCTOR: El repartidor ha confirmado formalmente la instrucción de retorno inmediato al Almacén Central (Cabudare Centro).`
      ]
    );

    // Notificar al despacho central
    if (req.app.get('io')) {
      req.app.get('io').emit('driver:return_acknowledged', {
        order_id: id,
        tracking_number: orderAck.tracking_number,
        acknowledged_at: orderAck.driver_return_ack_at,
        driver_name: req.user?.full_name || 'Conductor'
      });
      req.app.get('io').emit('notification:new', {
        id: `ack-${id}-${Date.now()}`,
        title: 'Conductor en retorno a Almacén Central',
        message: `El conductor de la guía ${orderAck.tracking_number} confirmó acuse y va en retorno a base.`,
        type: 'STATUS',
        reference_id: orderAck.tracking_number,
        created_at: new Date().toISOString()
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Retorno al Almacén Central confirmado y notificado a la central de despacho.',
      order: orderAck
    });
  } catch (err) {
    console.error('[OrderController.acknowledgeReturnOrder Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al registrar acuse de retorno.',
      error: err.message
    });
  }
};

// Bitácora Unificada del Sistema (Inventario + Pedidos + Eventos KYC/Sistema) con filtros avanzados
const getUnifiedAuditLogs = async (req, res) => {
  try {
    const {
      module = 'ALL',
      action = 'ALL',
      role = 'ALL',
      q = '',
      from = '',
      to = '',
      limit = 200
    } = req.query;

    const safeLimit = Math.min(500, Math.max(10, parseInt(limit, 10) || 200));
    const params = [];
    const whereClauses = [];

    if (module && module !== 'ALL') {
      params.push(module.toUpperCase());
      whereClauses.push(`module = $${params.length}`);
    }
    if (action && action !== 'ALL') {
      params.push(action.toUpperCase());
      whereClauses.push(`UPPER(action_type) = $${params.length}`);
    }
    if (role && role !== 'ALL') {
      params.push(role.toUpperCase());
      whereClauses.push(`UPPER(actor_role) = $${params.length}`);
    }
    if (q && q.trim()) {
      params.push(`%${q.trim()}%`);
      const idx = params.length;
      whereClauses.push(`(
        COALESCE(reference_code, '') ILIKE $${idx}
        OR COALESCE(entity_name, '') ILIKE $${idx}
        OR COALESCE(actor_name, '') ILIKE $${idx}
        OR COALESCE(details, '') ILIKE $${idx}
        OR COALESCE(action_type, '') ILIKE $${idx}
      )`);
    }
    if (from) {
      params.push(from);
      whereClauses.push(`created_at >= $${params.length}::date`);
    }
    if (to) {
      params.push(to);
      whereClauses.push(`created_at < ($${params.length}::date + INTERVAL '1 day')`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    params.push(safeLimit);

    const queryText = `
      WITH unified_events AS (
        SELECT
          im.id::text AS id,
          'INVENTORY'::text AS module,
          im.movement_type::text AS action_type,
          COALESCE(o.tracking_number, im.product_id, 'SKU')::text AS reference_code,
          im.product_name::text AS entity_name,
          im.quantity_delta::int AS quantity_delta,
          im.previous_stock::int AS previous_stock,
          im.new_stock::int AS new_stock,
          COALESCE(u.full_name, 'Sistema Automático')::text AS actor_name,
          COALESCE(u.role, 'SYSTEM')::text AS actor_role,
          COALESCE(im.notes, '')::text AS details,
          im.created_at
        FROM inventory_movements im
        LEFT JOIN users u ON im.actor_user_id = u.id
        LEFT JOIN orders o ON im.order_id = o.id

        UNION ALL

        SELECT
          l.id::text AS id,
          'ORDERS'::text AS module,
          l.new_status::text AS action_type,
          COALESCE(o.tracking_number, l.order_id::text)::text AS reference_code,
          COALESCE(o.client_name, 'Orden')::text AS entity_name,
          NULL::int AS quantity_delta,
          NULL::int AS previous_stock,
          NULL::int AS new_stock,
          COALESCE(u.full_name, 'Sistema Automático')::text AS actor_name,
          COALESCE(u.role, 'SYSTEM')::text AS actor_role,
          TRIM(CONCAT(
            CASE WHEN l.previous_status IS NOT NULL THEN CONCAT('[', l.previous_status, ' -> ', l.new_status, '] ') ELSE CONCAT('[', l.new_status, '] ') END,
            COALESCE(l.notes, '')
          ))::text AS details,
          l.created_at
        FROM order_status_logs l
        LEFT JOIN orders o ON l.order_id = o.id
        LEFT JOIN users u ON l.changed_by = u.id

        UNION ALL

        SELECT
          sn.id::text AS id,
          'SYSTEM'::text AS module,
          COALESCE(sn.type, 'INFO')::text AS action_type,
          COALESCE(sn.reference_id, 'SYS')::text AS reference_code,
          sn.title::text AS entity_name,
          NULL::int AS quantity_delta,
          NULL::int AS previous_stock,
          NULL::int AS new_stock,
          COALESCE(u.full_name, COALESCE(sn.role_target, 'Sistema'))::text AS actor_name,
          COALESCE(u.role, 'SYSTEM')::text AS actor_role,
          sn.message::text AS details,
          sn.created_at
        FROM system_notifications sn
        LEFT JOIN users u ON sn.user_id = u.id
      )
      SELECT *
      FROM unified_events
      ${whereSql}
      ORDER BY created_at DESC
      LIMIT $${params.length}
    `;

    const result = await db.query(queryText, params);
    return res.status(200).json({
      success: true,
      count: result.rows.length,
      logs: result.rows
    });
  } catch (err) {
    console.error('[OrderController.getUnifiedAuditLogs Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al consultar la bitácora unificada.',
      error: err.message
    });
  }
};

const WAREHOUSE_COORDS = { lat: 10.0305, lng: -69.2635 };

const calcHaversineMeters = (lat1, lon1, lat2, lon2) => {
  const R = 6371000;
  const toRad = (d) => (Number(d) * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// Marcar manualmente que el conductor llegó al almacén (validando cercanía <= 120m)
const markDriverArrivedWarehouse = async (req, res) => {
  try {
    const { id } = req.params;
    const { lat, lng } = req.body || {};

    if (req.user?.role === 'DRIVER') {
      let driverLat = lat !== undefined ? Number(lat) : null;
      let driverLng = lng !== undefined ? Number(lng) : null;

      if (driverLat === null || driverLng === null || isNaN(driverLat) || isNaN(driverLng)) {
        const drvRes = await db.query(
          'SELECT current_lat, current_lng FROM drivers WHERE user_id = $1 LIMIT 1',
          [req.user.id]
        );
        if (drvRes.rows.length > 0 && drvRes.rows[0].current_lat != null && drvRes.rows[0].current_lng != null) {
          driverLat = Number(drvRes.rows[0].current_lat);
          driverLng = Number(drvRes.rows[0].current_lng);
        }
      }

      if (driverLat === null || driverLng === null || isNaN(driverLat) || isNaN(driverLng)) {
        return res.status(403).json({
          success: false,
          message: 'No se detectan coordenadas GPS válidas. Acércate al Almacén Central (<= 120m) para reportar tu llegada.'
        });
      }

      const distMeters = calcHaversineMeters(driverLat, driverLng, WAREHOUSE_COORDS.lat, WAREHOUSE_COORDS.lng);
      if (distMeters > 120) {
        return res.status(403).json({
          success: false,
          distance_meters: Math.round(distMeters),
          message: `Aún no estás cerca del Almacén Central (estás a ${Math.round(distMeters)}m). Debes estar a <= 120m para confirmar llegada.`
        });
      }
    }

    const upd = await db.query(
      `UPDATE orders
       SET driver_arrived_warehouse_at = COALESCE(driver_arrived_warehouse_at, NOW()),
           dispute_status = 'DRIVER_AT_WAREHOUSE',
           driver_return_ack = true,
           driver_return_ack_at = COALESCE(driver_return_ack_at, NOW()),
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, tracking_number, driver_arrived_warehouse_at, dispute_status`,
      [id]
    );
    if (upd.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Orden no encontrada.' });
    }
    const ord = upd.rows[0];
    const notif = await db.query(
      `INSERT INTO system_notifications (role_target, title, message, type, reference_id)
       VALUES ('ADMIN', $1, $2, 'WARNING', $3) RETURNING *`,
      [
        `Conductor en Almacén · ${ord.tracking_number}`,
        `El conductor de la guía ${ord.tracking_number} reportó su llegada al Almacén Central para resolver la disputa.`,
        ord.tracking_number
      ]
    );
    if (req.app.get('io')) {
      if (notif.rows[0]) req.app.get('io').emit('notification:new', notif.rows[0]);
      req.app.get('io').emit('dispute:driver_at_warehouse', {
        order_id: ord.id,
        tracking_number: ord.tracking_number,
        arrived_at: ord.driver_arrived_warehouse_at
      });
    }
    return res.status(200).json({ success: true, order: ord });
  } catch (err) {
    console.error('[OrderController.markDriverArrivedWarehouse Error]', err);
    return res.status(500).json({ success: false, message: 'Error al registrar llegada al almacén.', error: err.message });
  }
};

// Resolución de disputa por Admin: Con pruebas (elimina calificación 1★), habilitar elección Cliente o reembolso 24h
const resolveDisputeOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const { resolution_type, proof_image, notes } = req.body;

    if (!['PROOF_VERIFIED', 'OFFER_CLIENT_CHOICE', 'AUTO_REFUND'].includes(resolution_type)) {
      return res.status(400).json({ success: false, message: 'Tipo de resolución inválido.' });
    }

    if (resolution_type === 'PROOF_VERIFIED' && !proof_image) {
      return res.status(400).json({
        success: false,
        message: 'Debes adjuntar la prueba/evidencia de entrega para cerrar el caso como entregado.'
      });
    }

    let query;
    let params;
    let logStatus;
    let clientTitle;
    let clientMsg;

    if (resolution_type === 'PROOF_VERIFIED') {
      // Elimina la calificación automática de 1 estrella y marca como resuelto con prueba
      query = `
        UPDATE orders
        SET is_disputed = false,
            status = 'DELIVERED',
            dispute_status = 'RESOLVED_PROOF',
            dispute_proof_image = $1,
            dispute_resolution_notes = $2,
            dispute_resolved_at = NOW(),
            client_confirmed_received = true,
            client_recipient_relationship = 'SELF',
            client_rating = NULL,
            client_feedback = NULL,
            client_feedback_at = NULL,
            updated_at = NOW()
        WHERE id = $3
        RETURNING *`;
      params = [proof_image, notes?.trim() || 'Despacho verificó pruebas válidas de entrega.', id];
      logStatus = 'RESOLVED_PROOF';
      clientTitle = 'Caso Resuelto con Evidencia';
      clientMsg = 'Despacho verificó las pruebas de entrega de tu pedido. Se retiró el reporte negativo y ya puedes consultar la evidencia.';
    } else if (resolution_type === 'OFFER_CLIENT_CHOICE') {
      query = `
        UPDATE orders
        SET is_disputed = false,
            dispute_status = 'AWAITING_CLIENT_CHOICE',
            dispute_resolution_notes = $1,
            dispute_resolved_at = NOW(),
            updated_at = NOW()
        WHERE id = $2
        RETURNING *`;
      params = [notes?.trim() || 'Caso atendido en almacén. El cliente puede elegir entre reenvío o reembolso.', id];
      logStatus = 'AWAITING_CLIENT_CHOICE';
      clientTitle = 'Caso Atendido · Elige Reenvío o Reembolso';
      clientMsg = 'Tu reporte fue atendido en Almacén Central. Entra a Mis Compras para elegir si deseas reenvío o reembolso.';
    } else {
      query = `
        UPDATE orders
        SET is_disputed = false,
            dispute_status = 'EXPIRED_REFUND',
            client_choice = 'REFUND',
            dispute_resolution_notes = $1,
            dispute_resolved_at = NOW(),
            updated_at = NOW()
        WHERE id = $2
        RETURNING *`;
      params = [notes?.trim() || 'Reembolso aprobado por vencimiento de plazo de 24 horas.', id];
      logStatus = 'EXPIRED_REFUND';
      clientTitle = 'Reembolso Aprobado (Plazo 24h)';
      clientMsg = 'El conductor no se presentó en el plazo de 1 día. Se aprobó tu reembolso y ya puedes calificar la atención.';
    }

    const upd = await db.query(query, params);
    if (upd.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Orden no encontrada.' });
    }
    const updatedOrder = upd.rows[0];

    await db.query(
      `INSERT INTO order_status_logs (order_id, previous_status, new_status, changed_by, notes)
       VALUES ($1, 'DISPUTED', $2, $3, $4)`,
      [id, logStatus, req.user?.id || null, updatedOrder.dispute_resolution_notes]
    );

    if (updatedOrder.client_user_id) {
      const notif = await db.query(
        `INSERT INTO system_notifications (user_id, role_target, title, message, type, reference_id)
         VALUES ($1, NULL, $2, $3, 'SUCCESS', $4) RETURNING *`,
        [
          updatedOrder.client_user_id,
          `${clientTitle} · ${updatedOrder.tracking_number}`,
          clientMsg,
          updatedOrder.tracking_number
        ]
      );
      if (req.app.get('io') && notif.rows[0]) {
        req.app.get('io').emit('notification:new', notif.rows[0]);
      }
    }

    if (req.app.get('io')) {
      req.app.get('io').emit('order:updated', updatedOrder);
      req.app.get('io').emit('dispute:resolved', { order_id: id, dispute_status: updatedOrder.dispute_status });
    }

    return res.status(200).json({
      success: true,
      message: 'Disputa resuelta correctamente.',
      order: updatedOrder
    });
  } catch (err) {
    console.error('[OrderController.resolveDisputeOrder Error]', err);
    return res.status(500).json({ success: false, message: 'Error al resolver disputa.', error: err.message });
  }
};

// Elección del cliente tras resolución (Reenvío o Reembolso)
const submitDisputeClientChoice = async (req, res) => {
  try {
    const { id } = req.params;
    const { choice } = req.body;
    if (!['RESEND', 'REFUND'].includes(choice)) {
      return res.status(400).json({ success: false, message: 'Elección inválida (RESEND o REFUND).' });
    }

    const existing = await db.query('SELECT * FROM orders WHERE id = $1', [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Orden no encontrada.' });
    }
    const ord = existing.rows[0];
    if (String(ord.client_user_id) !== String(req.user.id)) {
      return res.status(403).json({ success: false, message: 'No autorizado para decidir sobre esta orden.' });
    }

    let upd;
    let resendOrder = null;
    if (choice === 'RESEND') {
      // Cerrar orden original manteniendo su conductor original para historial
      upd = await db.query(
        `UPDATE orders
         SET is_disputed = false,
             dispute_status = 'RESEND_REQUESTED',
             client_choice = 'RESEND',
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [id]
      );

      // Crear nueva orden PENDING para que OTRO conductor la tome (excluyendo al original)
      const resendTracking = generateTrackingNumber();
      const resendNotes = `REENVÍO DE GUÍA ${ord.tracking_number}: ${ord.delivery_notes || 'Reposición aprobada por Despacho Central'}`;
      const insResend = await db.query(
        `INSERT INTO orders
          (tracking_number, client_user_id, client_name, client_phone, delivery_address,
           dest_lat, dest_lng, priority, status, assigned_driver_id, delivery_notes,
           total_amount, order_items, excluded_driver_id, resend_of_order_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'URGENT', 'PENDING', NULL, $8, 0.00, $9, $10, $11)
         RETURNING *`,
        [
          resendTracking,
          ord.client_user_id,
          ord.client_name,
          ord.client_phone,
          ord.delivery_address,
          ord.dest_lat,
          ord.dest_lng,
          resendNotes,
          JSON.stringify(ord.order_items || []),
          ord.assigned_driver_id || null,
          ord.id
        ]
      );
      resendOrder = insResend.rows[0];

      // Copiar detalle de ítems (sin volver a descontar stock)
      await db.query(
        `INSERT INTO order_items_detail (order_id, product_id, product_name, unit_price, quantity)
         SELECT $1, product_id, product_name, unit_price, quantity
         FROM order_items_detail
         WHERE order_id = $2`,
        [resendOrder.id, ord.id]
      );

      await db.query(
        `INSERT INTO order_status_logs (order_id, previous_status, new_status, changed_by, notes)
         VALUES ($1, NULL, 'PENDING', $2, $3)`,
        [resendOrder.id, req.user.id, `Orden de reenvío generada desde ${ord.tracking_number} (conductor original excluido).`]
      );
    } else {
      upd = await db.query(
        `UPDATE orders
         SET is_disputed = false,
             dispute_status = 'REFUNDED',
             client_choice = 'REFUND',
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [id]
      );
    }

    const updatedOrder = upd.rows[0];
    await db.query(
      `INSERT INTO order_status_logs (order_id, previous_status, new_status, changed_by, notes)
       VALUES ($1, 'AWAITING_CLIENT_CHOICE', $2, $3, $4)`,
      [
        id,
        choice === 'RESEND' ? 'RESEND_REQUESTED' : 'REFUNDED',
        req.user.id,
        choice === 'RESEND'
          ? `Cliente solicitó reenvío. Nueva guía creada: ${resendOrder?.tracking_number}.`
          : 'Cliente solicitó reembolso del pedido.'
      ]
    );

    const adminNotif = await db.query(
      `INSERT INTO system_notifications (role_target, title, message, type, reference_id)
       VALUES ('ADMIN', $1, $2, 'INFO', $3) RETURNING *`,
      [
        choice === 'RESEND'
          ? `Nueva Orden de Reenvío · ${resendOrder?.tracking_number}`
          : `Reembolso Solicitado · ${ord.tracking_number}`,
        choice === 'RESEND'
          ? `${ord.client_name} eligió REENVÍO de ${ord.tracking_number}. Se creó la nueva orden ${resendOrder?.tracking_number} disponible para otro conductor.`
          : `${ord.client_name} eligió el REEMBOLSO total tras resolver la disputa.`,
        resendOrder?.tracking_number || ord.tracking_number
      ]
    );

    if (req.app.get('io')) {
      req.app.get('io').emit('order:updated', updatedOrder);
      if (resendOrder) {
        req.app.get('io').emit('order:created', resendOrder);
      }
      if (adminNotif.rows[0]) req.app.get('io').emit('notification:new', adminNotif.rows[0]);
    }

    return res.status(200).json({
      success: true,
      message: choice === 'RESEND'
        ? `Reenvío creado con nueva guía ${resendOrder?.tracking_number} para otro conductor.`
        : 'Reembolso confirmado.',
      order: updatedOrder,
      resend_order: resendOrder
    });
  } catch (err) {
    console.error('[OrderController.submitDisputeClientChoice Error]', err);
    return res.status(500).json({ success: false, message: 'Error al registrar elección.', error: err.message });
  }
};

module.exports = {
  getAllOrders,
  createOrder,
  updateOrderStatus,
  getOrderByTracking,
  claimOrder,
  getMyOrders,
  getAnalyticsAndAudit,
  getUnifiedAuditLogs,
  submitOrderFeedback,
  getProductCatalogStats,
  submitDisputePeerTip,
  getDisputePeerTips,
  acknowledgeReturnOrder,
  markDriverArrivedWarehouse,
  resolveDisputeOrder,
  submitDisputeClientChoice
};
