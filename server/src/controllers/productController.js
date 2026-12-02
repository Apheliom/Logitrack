const db = require('../config/db');

// Listar productos activos para el catálogo de tienda (público)
const getActiveProducts = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, name, category, price::float AS price, description, image_url, stock, is_active, created_at
       FROM products
       WHERE is_active = true
       ORDER BY created_at ASC`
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

// Listar todos los productos (activos e inactivos) para administración
const getAllProductsAdmin = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT p.id, p.name, p.category, p.price::float AS price, p.description, p.image_url,
              p.stock, p.is_active, p.created_at, p.updated_at,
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
    const { name, category, price, description, image_url, stock = 50 } = req.body;

    if (!name?.trim() || !category?.trim() || price === undefined || !description?.trim() || !image_url?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Nombre, categoría, precio, descripción e imagen del producto son obligatorios.'
      });
    }

    const numericPrice = Number(price);
    const numericStock = Math.max(0, parseInt(stock, 10) || 0);
    if (isNaN(numericPrice) || numericPrice < 0) {
      return res.status(400).json({
        success: false,
        message: 'El precio debe ser un número válido mayor o igual a 0.'
      });
    }

    const result = await db.query(
      `INSERT INTO products (name, category, price, description, image_url, stock, is_active, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, true, $7)
       RETURNING id, name, category, price::float AS price, description, image_url, stock, is_active, created_at`,
      [
        name.trim(),
        category.trim(),
        numericPrice,
        description.trim(),
        image_url.trim(),
        numericStock,
        req.user?.id || null
      ]
    );

    const newProduct = result.rows[0];
    if (req.app.get('io')) {
      req.app.get('io').emit('catalog:updated', { action: 'created', product: newProduct });
    }

    return res.status(201).json({
      success: true,
      message: 'Producto creado y publicado en el catálogo.',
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
    const { name, category, price, description, image_url, stock, is_active } = req.body;

    const numericPrice = price !== undefined ? Number(price) : null;
    if (numericPrice !== null && (isNaN(numericPrice) || numericPrice < 0)) {
      return res.status(400).json({ success: false, message: 'Precio inválido.' });
    }

    const numericStock = stock !== undefined ? Math.max(0, parseInt(stock, 10) || 0) : null;

    const result = await db.query(
      `UPDATE products
       SET name = COALESCE($1, name),
           category = COALESCE($2, category),
           price = COALESCE($3, price),
           description = COALESCE($4, description),
           image_url = COALESCE($5, image_url),
           stock = COALESCE($6, stock),
           is_active = COALESCE($7, is_active),
           updated_at = NOW()
       WHERE id = $8
       RETURNING id, name, category, price::float AS price, description, image_url, stock, is_active, updated_at`,
      [
        name ? name.trim() : null,
        category ? category.trim() : null,
        numericPrice,
        description ? description.trim() : null,
        image_url ? image_url.trim() : null,
        numericStock,
        is_active !== undefined ? Boolean(is_active) : null,
        id
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Producto no encontrado.' });
    }

    const updated = result.rows[0];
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

// Eliminar o desactivar producto (preserva integridad histórica si tiene órdenes)
const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;

    // Quitar de carritos activos primero
    await db.query('DELETE FROM cart_items WHERE product_id = $1', [id]);

    const histCheck = await db.query(
      'SELECT 1 FROM order_items_detail WHERE product_id = $1 LIMIT 1',
      [id]
    );

    if (histCheck.rows.length > 0) {
      await db.query('UPDATE products SET is_active = false, updated_at = NOW() WHERE id = $1', [id]);
    } else {
      const delRes = await db.query('DELETE FROM products WHERE id = $1 RETURNING id', [id]);
      if (delRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Producto no encontrado.' });
      }
    }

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
  getAllProductsAdmin,
  createProduct,
  updateProduct,
  deleteProduct
};
