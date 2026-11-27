const express = require('express');
const router = express.Router();
const {
  getAllDrivers,
  updateDriverLocation,
  updateDriverStatus,
  getDriversAdminOverview,
  updateDriverAdminProfile,
  getDriverLocationHistory,
  reviewDriverKYC
} = require('../controllers/driverController');
const { verifyToken, requireRole } = require('../middleware/auth');

router.get('/', verifyToken, getAllDrivers);
router.get('/admin/overview', verifyToken, requireRole(['ADMIN']), getDriversAdminOverview);
router.get('/:driverId/history', verifyToken, getDriverLocationHistory);
router.put('/:driverId/profile', verifyToken, requireRole(['ADMIN']), updateDriverAdminProfile);
router.post('/:driverId/location', verifyToken, requireRole(['ADMIN', 'DRIVER']), updateDriverLocation);
router.patch('/:driverId/status', verifyToken, requireRole(['ADMIN', 'DRIVER']), updateDriverStatus);
router.post('/:driverId/kyc-review', verifyToken, requireRole(['ADMIN']), reviewDriverKYC);

module.exports = router;
