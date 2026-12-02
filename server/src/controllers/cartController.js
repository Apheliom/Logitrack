const db = require('../config/db');

const fetchCartWithItems = async (userId) => {
  const result = await db.query(
    `SELECT ci.id AS cart_item_id,
            ci.product_id,
            ci.quantity,
            ci.updated_at,
            p.name,
            p.category,
            p.price::float AS price,
            p.description,
            p.image_url,
            p.stock
     FROM cart_items ci
     INNER JOIN products p ON ci.product_id = p.id
     WHERE ci.user_id = $1 AND p.is_active = true
     ORDER BY ci.created_at ASC`,
    [userId]
  );

  const items = result.rows.map((r) => ({
    ...r,
    subtotal: Number((r.price * r.quantity).toFixed(2))
  }));
  const totalItems = items.reduce((acc, it) => acc + it.quantity, 0);
  const totalAmount = Number(items.reduce((acc, it) => acc + it.subtotal, 0).toFixed(2));

  return { items, totalItems, totalAmount };
};

const getCart = async (req, res) => {
  try {
    const cart = await fetchCartWithItems(req.user.id);
    return res.status(200).json({ success: true, ...cart });
  } catch (err) {
    console.error('[CartController.getCart Error]', err);
    return res.status(500).json({ success: false, message: 'Error al recuperar el carrito.', error: err.message });
  }
};

// Agregar o incrementar producto en carrito persistente
const upsertCartItem = async (req, res) => {
  try {
    const { product_id, quantity = 1, mode = 'add' } = req.body;
    const qty = parseInt(quantity, 10);

    if (!product_id || isNaN(qty)) {
      return res.status(400).json({ success: false, message: 'product_id y cantidad válida requeridos.' });
    }

    const prodCheck = await db.query(
      'SELECT id, stock, is_active FROM products WHERE id = $1',
      [product_id]
    );
    if (prodCheck.rows.length === 0 || !prodCheck.rows[0].is_active) {
      return res.status(404).json({ success: false, message: 'Producto no disponible en el catálogo.' });
    }

    if (qty <= 0 && mode === 'set') {
      await db.query(
        'DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2',
        [req.user.id, product_id]
      );
    } else if (mode === 'set') {
      await db.query(
        `INSERT INTO cart_items (user_id, product_id, quantity)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, product_id)
         DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = NOW()`,
        [req.user.id, product_id, Math.max(1, qty)]
      );
    } else {
      await db.query(
        `INSERT INTO cart_items (user_id, product_id, quantity)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, product_id)
         DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity, updated_at = NOW()`,
        [req.user.id, product_id, Math.max(1, qty)]
      );
    }

    const cart = await fetchCartWithItems(req.user.id);
    return res.status(200).json({ success: true, ...cart });
  } catch (err) {
    console.error('[CartController.upsertCartItem Error]', err);
    return res.status(500).json({ success: false, message: 'Error al actualizar el carrito.', error: err.message });
  }
};

// Eliminar un producto específico del carrito
const removeCartItem = async (req, res) => {
  try {
    const { productId } = req.params;
    await db.query(
      'DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2',
      [req.user.id, productId]
    );
    const cart = await fetchCartWithItems(req.user.id);
    return res.status(200).json({ success: true, ...cart });
  } catch (err) {
    console.error('[CartController.removeCartItem Error]', err);
    return res.status(500).json({ success: false, message: 'Error al quitar el producto.', error: err.message });
  }
};

// Vaciar carrito completo
const clearCart = async (req, res) => {
  try {
    await db.query('DELETE FROM cart_items WHERE user_id = $1', [req.user.id]);
    return res.status(200).json({ success: true, items: [], totalItems: 0, totalAmount: 0 });
  } catch (err) {
    console.error('[CartController.clearCart Error]', err);
    return res.status(500).json({ success: false, message: 'Error al vaciar el carrito.', error: err.message });
  }
};

module.exports = {
  getCart,
  upsertCartItem,
  removeCartItem,
  clearCart
};
