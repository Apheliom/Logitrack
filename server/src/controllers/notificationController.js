const db = require('../config/db');

const getNotifications = async (req, res) => {
  try {
    const role = req.user?.role || 'ALL';
    const userId = req.user?.id;

    const result = await db.query(
      `SELECT id, user_id, role_target, title, message, type, reference_id, is_read, created_at
       FROM system_notifications
       WHERE role_target = 'ALL' 
          OR role_target = $1 
          OR user_id = $2
       ORDER BY created_at DESC
       LIMIT 40`,
      [role, userId || '00000000-0000-0000-0000-000000000000']
    );

    return res.status(200).json({
      success: true,
      notifications: result.rows
    });
  } catch (err) {
    console.error('[NotificationController.getNotifications Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al obtener notificaciones.',
      error: err.message
    });
  }
};

const markNotificationAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    await db.query(
      `UPDATE system_notifications SET is_read = true WHERE id = $1`,
      [id]
    );

    return res.status(200).json({
      success: true,
      message: 'Notificación marcada como leída.'
    });
  } catch (err) {
    console.error('[NotificationController.markNotificationAsRead Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al marcar notificación.',
      error: err.message
    });
  }
};

const markAllNotificationsAsRead = async (req, res) => {
  try {
    const role = req.user?.role || 'ALL';
    const userId = req.user?.id;

    await db.query(
      `UPDATE system_notifications 
       SET is_read = true 
       WHERE (role_target = 'ALL' OR role_target = $1 OR user_id = $2) AND is_read = false`,
      [role, userId || '00000000-0000-0000-0000-000000000000']
    );

    return res.status(200).json({
      success: true,
      message: 'Todas las notificaciones fueron marcadas como leídas.'
    });
  } catch (err) {
    console.error('[NotificationController.markAllNotificationsAsRead Error]', err);
    return res.status(500).json({
      success: false,
      message: 'Error al marcar todas las notificaciones.',
      error: err.message
    });
  }
};

module.exports = {
  getNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead
};
