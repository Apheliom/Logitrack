const jwt = require('jsonwebtoken');
const db = require('../config/db');

// Listar productos activos para el catálogo de tienda (público)
const getActiveProducts = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT p.id, p.sku, p.name, p.category, p.price::float AS price, p.description, p.image_url,
              p.stock, COALESCE(p.min_stock, 5)::int AS min_stock, p.is_active, p.created_at,
              COALESCE(ROUND(AVG(pr.rating), 1), 0.0)::float AS avg_rating,
              COUNT(pr.id)::int AS review_count
       FROM products p
       LEFT JOIN product_reviews pr ON pr.product_id = p.id
       WHERE p.is_active = true
       GROUP BY p.id
       ORDER BY p.created_at ASC`
    );
    return res.status(200).json({
      success: true,
      products: result.rows
    });
  } catch (err) {
    console.error('[ProductController.getActiveProducts Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al consultar catálogo de productos.',
      error: err.message
    });
  }
};

// Obtener ficha completa de un producto + reseñas de clientes compradores
const getProductDetailById = async (req, res) => {
  try {
    const { id } = req.params;

    const prodRes = await db.query(
      `SELECT p.id, p.sku, p.name, p.category, p.price::float AS price, p.description, p.image_url,
              p.stock, COALESCE(p.min_stock, 5)::int AS min_stock, p.is_active, p.created_at,
              COALESCE((SELECT SUM(oid.quantity) FROM order_items_detail oid WHERE oid.product_id = p.id), 0)::int AS total_sold,
              COALESCE((SELECT ROUND(AVG(pr.rating), 1) FROM product_reviews pr WHERE pr.product_id = p.id), 0.0)::float AS avg_rating,
              COALESCE((SELECT COUNT(*) FROM product_reviews pr WHERE pr.product_id = p.id), 0)::int AS review_count
       FROM products p
       WHERE p.id = $1`,
      [id]
    );

    if (prodRes.rows.length === 0 || !prodRes.rows[0].is_active) {
      return res.status(404).json({ success: false, message: 'Producto no encontrado o no disponible.' });
    }

    const reviewsRes = await db.query(
      `SELECT pr.id, pr.rating, pr.comment, pr.created_at,
              u.id AS user_id, u.full_name AS author_name, u.avatar_url AS author_avatar,
              EXISTS (
                SELECT 1
                FROM order_items_detail oid
                INNER JOIN orders o ON o.id = oid.order_id
                WHERE oid.product_id = pr.product_id AND o.client_user_id = pr.user_id
              ) AS verified_purchase
       FROM product_reviews pr
       INNER JOIN users u ON u.id = pr.user_id
       WHERE pr.product_id = $1
       ORDER BY pr.created_at DESC`,
      [id]
    );

    let canReview = false;
    let userReview = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const decoded = jwt.verify(authHeader.split(' ')[1], process.env.JWT_SECRET || 'fallback_secret_key');
        if (decoded?.id) {
          const boughtRes = await db.query(
            `SELECT 1
             FROM order_items_detail oid
             INNER JOIN orders o ON o.id = oid.order_id
             WHERE oid.product_id = $1 AND o.client_user_id = $2
             LIMIT 1`,
            [id, decoded.id]
          );
          canReview = boughtRes.rows.length > 0;
          userReview = reviewsRes.rows.find((r) => r.user_id === decoded.id) || null;
        }
      } catch (_) {}
    }

    return res.status(200).json({
      success: true,
      product: prodRes.rows[0],
      reviews: reviewsRes.rows,
      can_review: canReview,
      user_review: userReview
    });
  } catch (err) {
    console.error('[ProductController.getProductDetailById Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al consultar la ficha del producto.',
      error: err.message
    });
  }
};

// Publicar o actualizar reseña verificada (solo compradores del producto)
const submitProductReview = async (req, res) => {
  try {
    const { id } = req.params;
    const { rating, comment } = req.body;
    const parsedRating = parseInt(rating, 10);

    if (isNaN(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      return res.status(400).json({
        success: false,
        message: 'La calificación debe ser entre 1 y 5 estrellas.'
      });
    }
    if (!comment || !comment.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Escribe un comentario sobre tu experiencia con el producto.'
      });
    }

    const boughtRes = await db.query(
      `SELECT 1
       FROM order_items_detail oid
       INNER JOIN orders o ON o.id = oid.order_id
       WHERE oid.product_id = $1 AND o.client_user_id = $2
       LIMIT 1`,
      [id, req.user.id]
    );

    if (boughtRes.rows.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'Solo los clientes que hayan comprado este producto pueden dejar una reseña.'
      });
    }

    await db.query(
      `INSERT INTO product_reviews (product_id, user_id, rating, comment)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (product_id, user_id)
       DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, created_at = NOW()`,
      [id, req.user.id, parsedRating, comment.trim()]
    );

    return res.status(200).json({
      success: true,
      message: 'Tu reseña ha sido publicada.'
    });
  } catch (err) {
    console.error('[ProductController.submitProductReview Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al guardar la reseña.',
      error: err.message
    });
  }
};

// Listar todos los productos (activos e inactivos) para administración
const getAllProductsAdmin = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT p.id, p.sku, p.name, p.category, p.price::float AS price,
              COALESCE(p.cost_price, 0)::float AS cost_price,
              p.description, p.image_url,
              p.stock, COALESCE(p.min_stock, 5)::int AS min_stock,
              p.is_active, p.created_at, p.updated_at,
              COALESCE(SUM(oid.quantity), 0)::int AS total_sold
       FROM products p
       LEFT JOIN order_items_detail oid ON oid.product_id = p.id
       GROUP BY p.id
       ORDER BY p.created_at DESC`
    );
    return res.status(200).json({
      success: true,
      products: result.rows
    });
  } catch (err) {
    console.error('[ProductController.getAllProductsAdmin Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al listar productos para administración.',
      error: err.message
    });
  }
};

// Crear producto desde panel administrativo (sin programar)
const createProduct = async (req, res) => {
  try {
    const {
      sku,
      name,
      category,
      price,
      cost_price = 0,
      description,
      image_url,
      stock = 50,
      min_stock = 5
    } = req.body;

    if (!name?.trim() || !category?.trim() || price === undefined || !description?.trim() || !image_url?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Nombre, categoría, precio, descripción e imagen del producto son obligatorios.'
      });
    }

    const numericPrice = Number(price);
    const numericCost = Math.max(0, Number(cost_price) || 0);
    const numericStock = Math.max(0, parseInt(stock, 10) || 0);
    const numericMinStock = Math.max(0, parseInt(min_stock, 10) || 5);
    if (isNaN(numericPrice) || numericPrice < 0) {
      return res.status(400).json({
        success: false,
        message: 'El precio debe ser un número válido mayor o igual a 0.'
      });
    }

    const result = await db.query(
      `INSERT INTO products (sku, name, category, price, cost_price, description, image_url, stock, min_stock, is_active, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, $10)
       RETURNING id, sku, name, category, price::float AS price, cost_price::float AS cost_price, description, image_url, stock, min_stock, is_active, created_at`,
      [
        sku ? sku.trim().toUpperCase() : null,
        name.trim(),
        category.trim(),
        numericPrice,
        numericCost,
        description.trim(),
        image_url.trim(),
        numericStock,
        numericMinStock,
        req.user?.id || null
      ]
    );

    const newProduct = result.rows[0];
    await db.query(
      `INSERT INTO inventory_movements
        (product_id, product_name, movement_type, quantity_delta, previous_stock, new_stock, actor_user_id, notes)
       VALUES ($1, $2, 'PRODUCT_CREATED', $3, 0, $3, $4, $5)`,
      [
        newProduct.id,
        newProduct.name,
        numericStock,
        req.user?.id || null,
        `Alta inicial en inventario (${newProduct.sku || newProduct.id.slice(0, 8)})`
      ]
    );

    if (req.app.get('io')) {
      req.app.get('io').emit('catalog:updated', { action: 'created', product: newProduct });
    }

    return res.status(201).json({
      success: true,
      message: 'Producto creado y publicado en el inventario.',
      product: newProduct
    });
  } catch (err) {
    console.error('[ProductController.createProduct Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al crear el producto.',
      error: err.message
    });
  }
};

// Actualizar producto existente
const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const { sku, name, category, price, cost_price, description, image_url, stock, min_stock, is_active } = req.body;

    const numericPrice = price !== undefined ? Number(price) : null;
    if (numericPrice !== null && (isNaN(numericPrice) || numericPrice < 0)) {
      return res.status(400).json({ success: false, message: 'Precio inválido.' });
    }
    const numericCost = cost_price !== undefined ? Math.max(0, Number(cost_price) || 0) : null;
    const numericStock = stock !== undefined ? Math.max(0, parseInt(stock, 10) || 0) : null;
    const numericMinStock = min_stock !== undefined ? Math.max(0, parseInt(min_stock, 10) || 0) : null;

    const prevRes = await db.query('SELECT id, name, stock FROM products WHERE id = $1', [id]);
    if (prevRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Producto no encontrado.' });
    }
    const prevStock = prevRes.rows[0].stock;

    const result = await db.query(
      `UPDATE products
       SET sku = COALESCE($1, sku),
           name = COALESCE($2, name),
           category = COALESCE($3, category),
           price = COALESCE($4, price),
           cost_price = COALESCE($5, cost_price),
           description = COALESCE($6, description),
           image_url = COALESCE($7, image_url),
           stock = COALESCE($8, stock),
           min_stock = COALESCE($9, min_stock),
           is_active = COALESCE($10, is_active),
           updated_at = NOW()
       WHERE id = $11
       RETURNING id, sku, name, category, price::float AS price, cost_price::float AS cost_price, description, image_url, stock, min_stock, is_active, updated_at`,
      [
        sku !== undefined ? (sku ? sku.trim().toUpperCase() : null) : null,
        name ? name.trim() : null,
        category ? category.trim() : null,
        numericPrice,
        numericCost,
        description ? description.trim() : null,
        image_url ? image_url.trim() : null,
        numericStock,
        numericMinStock,
        is_active !== undefined ? Boolean(is_active) : null,
        id
      ]
    );

    const updated = result.rows[0];
    const delta = updated.stock - prevStock;
    const movementType = delta > 0 ? 'ADJUST_IN' : delta < 0 ? 'ADJUST_OUT' : 'PRODUCT_UPDATED';
    await db.query(
      `INSERT INTO inventory_movements
        (product_id, product_name, movement_type, quantity_delta, previous_stock, new_stock, actor_user_id, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        updated.id,
        updated.name,
        movementType,
        delta,
        prevStock,
        updated.stock,
        req.user?.id || null,
        delta !== 0
          ? `Edición de ficha con ajuste de stock (${prevStock} -> ${updated.stock})`
          : 'Actualización de ficha / estado de producto'
      ]
    );

    if (req.app.get('io')) {
      req.app.get('io').emit('catalog:updated', { action: 'updated', product: updated });
    }

    return res.status(200).json({
      success: true,
      message: 'Producto actualizado correctamente.',
      product: updated
    });
  } catch (err) {
    console.error('[ProductController.updateProduct Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al actualizar el producto.',
      error: err.message
    });
  }
};

// Ajuste rápido de stock con registro forense en bitácora
const adjustProductStock = async (req, res) => {
  const client = await db.pool.connect();
  try {
    const { id } = req.params;
    const { delta, movement_type, notes } = req.body;
    const parsedDelta = parseInt(delta, 10);

    if (isNaN(parsedDelta) || parsedDelta === 0) {
      return res.status(400).json({
        success: false,
        message: 'El ajuste de unidades (delta) debe ser un entero distinto de cero.'
      });
    }

    await client.query('BEGIN');
    const prodRes = await client.query(
      'SELECT id, name, stock FROM products WHERE id = $1 FOR UPDATE',
      [id]
    );
    if (prodRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Producto no encontrado.' });
    }

    const prod = prodRes.rows[0];
    const nextStock = prod.stock + parsedDelta;
    if (nextStock < 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        message: `El ajuste dejaría el stock en negativo (${nextStock}). Disponible actual: ${prod.stock}.`
      });
    }

    const updatedRes = await client.query(
      `UPDATE products
       SET stock = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, sku, name, category, price::float AS price, cost_price::float AS cost_price, description, image_url, stock, min_stock, is_active, updated_at`,
      [nextStock, prod.id]
    );

    const resolvedType = movement_type || (parsedDelta > 0 ? 'IN_RESTOCK' : 'ADJUST_OUT');
    await client.query(
      `INSERT INTO inventory_movements
        (product_id, product_name, movement_type, quantity_delta, previous_stock, new_stock, actor_user_id, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        prod.id,
        prod.name,
        resolvedType,
        parsedDelta,
        prod.stock,
        nextStock,
        req.user?.id || null,
        notes?.trim() || (parsedDelta > 0 ? 'Reposición manual de inventario' : 'Ajuste / salida manual de inventario')
      ]
    );

    await client.query('COMMIT');

    const updated = updatedRes.rows[0];
    if (req.app.get('io')) {
      req.app.get('io').emit('catalog:updated', { action: 'stock_adjusted', product: updated });
    }

    return res.status(200).json({
      success: true,
      message: 'Stock actualizado y registrado en bitácora.',
      product: updated
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[ProductController.adjustProductStock Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al ajustar stock del producto.',
      error: err.message
    });
  } finally {
    client.release();
  }
};

// Eliminar o desactivar producto (preserva integridad histórica si tiene órdenes)
const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await db.query('SELECT id, name, stock FROM products WHERE id = $1', [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Producto no encontrado.' });
    }
    const targetProd = existing.rows[0];

    // Quitar de carritos activos primero
    await db.query('DELETE FROM cart_items WHERE product_id = $1', [id]);

    const histCheck = await db.query(
      'SELECT 1 FROM order_items_detail WHERE product_id = $1 LIMIT 1',
      [id]
    );

    if (histCheck.rows.length > 0) {
      await db.query('UPDATE products SET is_active = false, updated_at = NOW() WHERE id = $1', [id]);
    } else {
      await db.query('DELETE FROM products WHERE id = $1', [id]);
    }

    await db.query(
      `INSERT INTO inventory_movements
        (product_id, product_name, movement_type, quantity_delta, previous_stock, new_stock, actor_user_id, notes)
       VALUES ($1, $2, 'PRODUCT_DELETED', 0, $3, $4, $5, $6)`,
      [
        histCheck.rows.length > 0 ? targetProd.id : null,
        targetProd.name,
        targetProd.stock,
        histCheck.rows.length > 0 ? targetProd.stock : 0,
        req.user?.id || null,
        histCheck.rows.length > 0
          ? 'Producto archivado (mantiene historial de órdenes)'
          : 'Producto eliminado permanentemente del inventario'
      ]
    );

    if (req.app.get('io')) {
      req.app.get('io').emit('catalog:updated', { action: 'deleted', productId: id });
    }

    return res.status(200).json({
      success: true,
      message: histCheck.rows.length > 0
        ? 'Producto ocultado del catálogo (se mantiene registro histórico en pedidos).'
        : 'Producto eliminado del catálogo.'
    });
  } catch (err) {
    console.error('[ProductController.deleteProduct Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al eliminar producto.',
      error: err.message
    });
  }
};

module.exports = {
  getActiveProducts,
  getProductDetailById,
  submitProductReview,
  getAllProductsAdmin,
  createProduct,
  updateProduct,
  adjustProductStock,
  deleteProduct
};
