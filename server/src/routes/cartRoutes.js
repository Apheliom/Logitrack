const express = require('express');
const router = express.Router();
const {
  getCart,
  upsertCartItem,
  removeCartItem,
  clearCart
} = require('../controllers/cartController');
const { verifyToken } = require('../middleware/auth');

router.use(verifyToken);

router.get('/', getCart);
router.post('/items', upsertCartItem);
router.delete('/items/:productId', removeCartItem);
router.delete('/', clearCart);

module.exports = router;
