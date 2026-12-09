const express = require('express');
const router = express.Router();
const {
  getActiveProducts,
  getProductDetailById,
  submitProductReview,
  toggleReviewLike,
  getAllProductsAdmin,
  createProduct,
  updateProduct,
  adjustProductStock,
  deleteProduct
} = require('../controllers/productController');
const { verifyToken, requireRole } = require('../middleware/auth');

router.get('/', getActiveProducts);
router.get('/admin/all', verifyToken, requireRole(['ADMIN']), getAllProductsAdmin);
router.get('/:id', getProductDetailById);
router.post('/:id/reviews', verifyToken, submitProductReview);
router.post('/:id/reviews/:reviewId/like', verifyToken, toggleReviewLike);
router.post('/', verifyToken, requireRole(['ADMIN']), createProduct);
router.post('/:id/adjust-stock', verifyToken, requireRole(['ADMIN']), adjustProductStock);
router.put('/:id', verifyToken, requireRole(['ADMIN']), updateProduct);
router.delete('/:id', verifyToken, requireRole(['ADMIN']), deleteProduct);

module.exports = router;
