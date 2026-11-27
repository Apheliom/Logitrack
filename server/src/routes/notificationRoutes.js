const express = require('express');
const router = express.Router();
const {
  getNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead
} = require('../controllers/notificationController');
const { verifyToken } = require('../middleware/auth');

router.get('/', verifyToken, getNotifications);
router.patch('/:id/read', verifyToken, markNotificationAsRead);
router.post('/mark-all-read', verifyToken, markAllNotificationsAsRead);

module.exports = router;
