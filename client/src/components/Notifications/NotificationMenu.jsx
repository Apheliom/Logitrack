import React, { useState, useEffect, useRef } from 'react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import {
  Bell,
  Check,
  ShieldAlert,
  AlertTriangle,
  Package,
  Truck,
  CheckCheck,
  Clock,
  X
} from 'lucide-react';

export const NotificationMenu = ({ dark = false }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const menuRef = useRef(null);
  const { user } = useAuth();
  const { socket } = useSocket();

  // Reproductor nativo de tono de alerta pericial (Web Audio API)
  const playAlertTone = (type) => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (type === 'DISPUTE') {
        // Tono de alarma aguda de dos pulsos
        osc.frequency.setValueAtTime(880, audioCtx.currentTime); // A5
        osc.frequency.setValueAtTime(659.25, audioCtx.currentTime + 0.15); // E5
        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
        osc.start(audioCtx.currentTime);
        osc.stop(audioCtx.currentTime + 0.4);
      } else {
        // Tono suave de notificación estándar
        osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
        gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.25);
        osc.start(audioCtx.currentTime);
        osc.stop(audioCtx.currentTime + 0.25);
      }
    } catch (_) {}
  };

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const res = await api.get('/notifications');
      if (res.success && res.notifications) {
        setNotifications(res.notifications);
        setUnreadCount(res.notifications.filter(n => !n.is_read).length);
      }
    } catch (err) {
      console.warn('[NotificationMenu] Error al cargar:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();

    // Cerrar al hacer clic afuera
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Escuchar notificaciones entrantes vía Socket.io (segmentado por usuario y rol)
  useEffect(() => {
    if (!socket || !user) return;

    const isRelevantToUser = (notif) => {
      if (!notif) return false;
      if (notif.user_id && String(notif.user_id) === String(user.id)) return true;
      if (notif.role_target === 'ALL') return true;
      if (notif.role_target && notif.role_target === user.role) return true;
      return false;
    };

    const handleNewNotif = (notif) => {
      if (!isRelevantToUser(notif)) return;
      playAlertTone(notif.type);
      setNotifications(prev => [notif, ...prev.filter(n => n.id !== notif.id)]);
      setUnreadCount(prev => prev + 1);
    };

    const handleDispute = (disputeData) => {
      if (user.role !== 'ADMIN') return;
      playAlertTone('DISPUTE');
      const disputeNotif = {
        id: `disp-${disputeData.order_id}-${Date.now()}`,
        title: `¡Alerta Roja! Guía ${disputeData.tracking_number}`,
        message: `Cliente ${disputeData.client_name || 'Titular'} reportó NO haber recibido su pedido. Conductor: ${disputeData.driver_name}.`,
        type: 'DISPUTE',
        reference_id: disputeData.tracking_number,
        is_read: false,
        created_at: disputeData.disputed_at || new Date().toISOString()
      };
      setNotifications(prev => [disputeNotif, ...prev]);
      setUnreadCount(prev => prev + 1);
    };

    socket.on('notification:new', handleNewNotif);
    socket.on('alert:delivery_dispute', handleDispute);

    return () => {
      socket.off('notification:new', handleNewNotif);
      socket.off('alert:delivery_dispute', handleDispute);
    };
  }, [socket, user?.id, user?.role]);

  const handleMarkAsRead = async (id, e) => {
    e?.stopPropagation();
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications(prev =>
        prev.map(n => n.id === id ? { ...n, is_read: true } : n)
      );
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (_) {}
  };

  const handleMarkAllRead = async () => {
    try {
      await api.post('/notifications/mark-all-read');
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch (_) {}
  };

  const getNotifIcon = (type) => {
    switch (type) {
      case 'DISPUTE':
        return <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />;
      case 'ALERT':
        return <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />;
      case 'ORDER':
        return <Package className="w-4 h-4 text-orange-600 shrink-0" />;
      case 'STATUS':
        return <Truck className="w-4 h-4 text-emerald-600 shrink-0" />;
      default:
        return <Bell className="w-4 h-4 text-slate-500 shrink-0" />;
    }
  };

  return (
    <div className="relative" ref={menuRef}>
      {/* Botón Campana con Badge */}
      <button
        onClick={() => {
          setIsOpen(!isOpen);
          if (!isOpen) fetchNotifications();
        }}
        className={`relative p-2 rounded-xl border transition-all ${
          isOpen
            ? 'bg-orange-600 border-orange-500 text-white shadow-2xs'
            : dark
              ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800 shadow-2xs'
              : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 shadow-2xs'
        }`}
        title="Centro de Notificaciones"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white shadow-xs animate-pulse">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Menú Desplegable */}
      {isOpen && (
        <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-[4.25rem] sm:top-auto sm:mt-2 sm:w-96 rounded-2xl bg-white border border-slate-200/90 shadow-xl z-[999] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          {/* Encabezado */}
          <div className="p-3.5 bg-slate-50/90 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                Notificaciones
              </span>
              {unreadCount > 0 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                  {unreadCount} nuevas
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="text-[11px] font-semibold text-orange-600 hover:text-orange-800 flex items-center gap-1 transition"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Marcar leídas</span>
              </button>
            )}
          </div>

          {/* Lista de Notificaciones */}
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 text-xs">
            {loading && notifications.length === 0 ? (
              <div className="p-8 text-center text-slate-400">
                <div className="w-5 h-5 border-2 border-orange-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                <span>Cargando notificaciones...</span>
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center text-slate-400 space-y-1">
                <Bell className="w-7 h-7 mx-auto text-slate-300 mb-1" />
                <p className="font-semibold text-slate-600">Bandeja al día</p>
                <p className="text-[11px]">No hay notificaciones pendientes en este momento.</p>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => !n.is_read && handleMarkAsRead(n.id)}
                  className={`p-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                    !n.is_read ? 'bg-orange-50/40 hover:bg-orange-50/70' : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className={`p-2 rounded-xl mt-0.5 border ${
                    n.type === 'DISPUTE'
                      ? 'bg-rose-50 border-rose-200'
                      : n.type === 'ALERT'
                      ? 'bg-amber-50 border-amber-200'
                      : n.type === 'STATUS'
                      ? 'bg-emerald-50 border-emerald-200'
                      : 'bg-orange-50 border-orange-200'
                  }`}>
                    {getNotifIcon(n.type)}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className={`font-bold text-xs truncate ${
                        n.type === 'DISPUTE' ? 'text-rose-950' : 'text-slate-900'
                      }`}>
                        {n.title}
                      </span>
                      {!n.is_read && (
                        <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" title="No leída" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-snug line-clamp-2">
                      {n.message}
                    </p>
                    <div className="flex items-center justify-between mt-1.5 text-[10px] text-slate-400">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      {!n.is_read && (
                        <button
                          onClick={(e) => handleMarkAsRead(n.id, e)}
                          className="text-slate-400 hover:text-orange-600 flex items-center gap-0.5 transition"
                        >
                          <Check className="w-3 h-3" />
                          <span>Leída</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
