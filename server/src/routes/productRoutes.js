const express = require('express');
const router = express.Router();
const {
  getActiveProducts,
  getAllProductsAdmin,
  createProduct,
  updateProduct,
  deleteProduct
} = require('../controllers/productController');
const { verifyToken, requireRole } = require('../middleware/auth');

router.get('/', getActiveProducts);
router.get('/admin/all', verifyToken, requireRole(['ADMIN']), getAllProductsAdmin);
router.post('/', verifyToken, requireRole(['ADMIN']), createProduct);
router.put('/:id', verifyToken, requireRole(['ADMIN']), updateProduct);
router.delete('/:id', verifyToken, requireRole(['ADMIN']), deleteProduct);

module.exports = router;
