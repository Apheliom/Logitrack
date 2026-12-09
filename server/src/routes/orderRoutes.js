const express = require('express');
const router = express.Router();
const {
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
  resolveDisputeOrder,
  submitDisputeClientChoice,
  markDriverArrivedWarehouse
} = require('../controllers/orderController');
const { verifyToken, requireRole } = require('../middleware/auth');

// Endpoint público para el cliente final y catálogo (no requiere JWT)
router.get('/track/:trackingNumber', getOrderByTracking);
router.post('/track/:trackingNumber/feedback', submitOrderFeedback);
router.get('/store/product-stats', getProductCatalogStats);

// Endpoints protegidos
router.get('/my-orders', verifyToken, getMyOrders);
router.get('/analytics/overview', verifyToken, requireRole(['ADMIN']), getAnalyticsAndAudit);
router.get('/audit/logs', verifyToken, requireRole(['ADMIN']), getUnifiedAuditLogs);
router.patch('/:id/claim', verifyToken, requireRole(['ADMIN', 'DRIVER']), claimOrder);
router.post('/:id/dispute-tip', verifyToken, requireRole(['ADMIN', 'DRIVER']), submitDisputePeerTip);
router.get('/:id/dispute-tips', verifyToken, requireRole(['ADMIN', 'DRIVER']), getDisputePeerTips);
router.post('/:id/ack-return', verifyToken, requireRole(['ADMIN', 'DRIVER']), acknowledgeReturnOrder);
router.post('/:id/dispute/arrived-warehouse', verifyToken, requireRole(['ADMIN', 'DRIVER']), markDriverArrivedWarehouse);
router.post('/:id/dispute/resolve', verifyToken, requireRole(['ADMIN']), resolveDisputeOrder);
router.post('/:id/dispute/client-choice', verifyToken, submitDisputeClientChoice);

router.get('/', verifyToken, getAllOrders);
router.post('/', verifyToken, createOrder); // Permitir creación a clientes y admin
router.patch('/:id/status', verifyToken, requireRole(['ADMIN', 'DRIVER']), updateOrderStatus);

module.exports = router;
