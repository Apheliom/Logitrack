import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { PageHero } from '../components/UI/PageHero';
import {
  Package,
  Truck,
  CheckCircle2,
  Clock,
  ArrowRight,
  ShoppingBag,
  MapPin,
  RotateCw,
  Star,
  ShieldAlert,
  AlertTriangle,
  MessageSquare,
  Send,
  Check,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

export const ClientOrdersPage = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  // Estados de formularios rápidos de retroalimentación por orden
  const [feedbackForms, setFeedbackForms] = useState({});

  const loadOrders = async () => {
    try {
      setLoading(true);
      const res = await api.get('/orders/my-orders');
      if (res.success) {
        setOrders(res.orders || []);
      }
    } catch (err) {
      console.error('[ClientOrdersPage Error]', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const getFormState = (orderId) => {
    return feedbackForms[orderId] || {
      receptionType: 'SELF',
      rating: 5,
      feedback: '',
      isSubmitting: false,
      isOpen: false,
      successMsg: ''
    };
  };

  const updateFormState = (orderId, updates) => {
    setFeedbackForms(prev => ({
      ...prev,
      [orderId]: {
        ...getFormState(orderId),
        ...updates
      }
    }));
  };

  const handleSubmitInlineFeedback = async (order) => {
    const form = getFormState(order.id);
    try {
      updateFormState(order.id, { isSubmitting: true });
      const isDispute = form.receptionType === 'NOT_RECEIVED';

      const res = await api.post(`/orders/track/${order.tracking_number}/feedback`, {
        confirmed_by_client: !isDispute && form.receptionType === 'SELF',
        relationship: form.receptionType,
        rating: isDispute ? 1 : form.rating,
        feedback: isDispute
          ? (form.feedback.trim() || 'RECLAMO: El cliente declara no haber recibido el pedido ni firmado la entrega.')
          : form.feedback
      });

      if (res.success && res.order) {
        // Actualizar la orden localmente para reflejar de inmediato el cambio
        setOrders(prev => prev.map(o => o.id === order.id ? { ...o, ...res.order } : o));
        updateFormState(order.id, {
          isSubmitting: false,
          isOpen: false,
          successMsg: isDispute
            ? '¡Reporte de irregularidad registrado! La central de despacho ha sido notificada.'
            : '¡Calificación registrada con éxito!'
        });
      }
    } catch (err) {
      alert('Error al guardar calificación: ' + (err.message || 'Error de conexión'));
      updateFormState(order.id, { isSubmitting: false });
    }
  };

  // Helper de estilos y colores temáticos por estado
  const getStatusTheme = (order) => {
    if (order.dispute_status === 'AWAITING_CLIENT_CHOICE') {
      return {
        cardBg: 'bg-orange-50/70 border-orange-300 ring-2 ring-orange-200/60',
        badgeBg: 'bg-orange-600 text-white',
        statusLabel: 'Caso Atendido · Elige Reenvío o Reembolso',
        icon: <AlertTriangle className="w-4 h-4 text-orange-600" />,
        accentText: 'text-orange-950',
        dotColor: 'bg-orange-500 animate-pulse'
      };
    }
    if (order.dispute_status === 'RESOLVED_PROOF') {
      return {
        cardBg: 'bg-emerald-50/60 border-emerald-300 shadow-xs',
        badgeBg: 'bg-emerald-600 text-white',
        statusLabel: 'Resuelto con Prueba de Entrega',
        icon: <CheckCircle2 className="w-4 h-4 text-emerald-600" />,
        accentText: 'text-emerald-950',
        dotColor: 'bg-emerald-500'
      };
    }
    if (order.dispute_status === 'REFUNDED' || order.dispute_status === 'EXPIRED_REFUND') {
      return {
        cardBg: 'bg-slate-50 border-slate-300 shadow-xs',
        badgeBg: 'bg-slate-800 text-white',
        statusLabel: order.dispute_status === 'EXPIRED_REFUND' ? 'Resuelto · Reembolso Automático (24h)' : 'Resuelto · Reembolso Aprobado',
        icon: <CheckCircle2 className="w-4 h-4 text-emerald-600" />,
        accentText: 'text-slate-900',
        dotColor: 'bg-emerald-500'
      };
    }
    if (order.is_disputed) {
      return {
        cardBg: 'bg-rose-50/60 border-rose-300 ring-2 ring-rose-200/60',
        badgeBg: 'bg-rose-600 text-white',
        statusLabel: 'Entrega en Disputa / No Recibida',
        icon: <ShieldAlert className="w-4 h-4 text-rose-600" />,
        accentText: 'text-rose-900',
        dotColor: 'bg-rose-500'
      };
    }

    switch (order.status) {
      case 'DELIVERED':
        return {
          cardBg: 'bg-gradient-to-br from-emerald-50/60 via-white to-white border-emerald-300 shadow-xs hover:border-emerald-400',
          badgeBg: 'bg-emerald-600 text-white',
          statusLabel: 'Entregado con Éxito',
          icon: <CheckCircle2 className="w-4 h-4 text-emerald-600" />,
          accentText: 'text-emerald-950',
          dotColor: 'bg-emerald-500'
        };
      case 'IN_TRANSIT':
        return {
          cardBg: 'bg-gradient-to-br from-indigo-50/60 via-white to-white border-indigo-300 shadow-xs hover:border-indigo-400',
          badgeBg: 'bg-indigo-600 text-white',
          statusLabel: 'En Ruta hacia tu Dirección',
          icon: <Truck className="w-4 h-4 text-indigo-600" />,
          accentText: 'text-indigo-950',
          dotColor: 'bg-indigo-500 animate-pulse'
        };
      case 'ASSIGNED':
        return {
          cardBg: 'bg-gradient-to-br from-sky-50/60 via-white to-white border-sky-300 shadow-xs hover:border-sky-400',
          badgeBg: 'bg-sky-600 text-white',
          statusLabel: 'Repartidor Asignado',
          icon: <Package className="w-4 h-4 text-sky-600" />,
          accentText: 'text-sky-950',
          dotColor: 'bg-sky-500'
        };
      case 'PENDING':
      default:
        return {
          cardBg: 'bg-gradient-to-br from-amber-50/60 via-white to-white border-amber-300 shadow-xs hover:border-amber-400',
          badgeBg: 'bg-amber-600 text-white',
          statusLabel: 'En Preparación / Cola de Despacho',
          icon: <Clock className="w-4 h-4 text-amber-600" />,
          accentText: 'text-amber-950',
          dotColor: 'bg-amber-500'
        };
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">

      {/* Header */}
      <PageHero
        icon={Package}
        eyebrow="Mis Compras"
        title="Mis Pedidos y Envíos"
        subtitle="Monitorea el progreso de tus órdenes, valida las entregas y califica a tus repartidores."
        actions={
          <>
            <button
              onClick={loadOrders}
              className="p-2.5 rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 text-slate-200 transition"
              title="Actualizar listado"
            >
              <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <Link
              to="/store"
              className="flex items-center gap-2 px-4 py-2.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold uppercase tracking-wider shadow-sm transition"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Ir a la Tienda</span>
            </Link>
          </>
        }
      />

      {/* Orders List */}
      <div className="space-y-5">
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-sm flex items-center justify-center gap-2">
            <div className="w-5 h-5 border-2 border-orange-600 border-t-transparent rounded-full animate-spin" />
            <span>Cargando tus paquetes...</span>
          </div>
        ) : orders.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center">
              <Package className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Aún no tienes pedidos registrados</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Ingresa al catálogo online, añade tus productos favoritos y podrás hacer el seguimiento detallado de entrega en vivo.
              </p>
            </div>
            <Link
              to="/store"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-600 text-white text-xs font-bold rounded-xl shadow-xs hover:bg-orange-700 transition"
            >
              <span>Explorar Tienda</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          orders.map((order) => {
            const theme = getStatusTheme(order);
            const form = getFormState(order.id);
            const hasEvaluated = order.client_confirmed_received !== null && order.client_confirmed_received !== undefined;

            return (
              <div
                key={order.id}
                className={`border rounded-3xl p-6 transition-all space-y-4 ${theme.cardBg}`}
              >
                {/* Cabecera de la Tarjeta con Badges Coloridos */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200/80 gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-white rounded-2xl border border-slate-200/90 shadow-2xs">
                      {theme.icon}
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Número de Guía
                      </span>
                      <div className="text-base font-mono font-bold text-slate-900">
                        {order.tracking_number}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-center">
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold shadow-2xs ${theme.badgeBg}`}>
                      <span className={`w-2 h-2 rounded-full ${order.status === 'DELIVERED' ? 'bg-white' : 'bg-emerald-300 animate-ping'}`} />
                      <span>{theme.statusLabel}</span>
                    </span>
                  </div>
                </div>

                {/* Detalle del Pedido y Destino */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-3 bg-white/80 rounded-2xl border border-slate-200/70 space-y-2">
                    <span className="text-slate-400 font-semibold block">Productos y Detalle de Compra:</span>
                    {Array.isArray(order.order_items) && order.order_items.length > 0 ? (
                      <div className="space-y-1.5">
                        {order.order_items.map((item, idx) => (
                          <div key={`${order.id}-${item.id || idx}`} className="flex items-center justify-between gap-2 bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-200/60">
                            <span className="text-slate-800 font-medium truncate">
                              {item.quantity || 1}x {item.name || 'Producto'}
                            </span>
                            {item.id && (
                              <Link
                                to={`/store/product/${item.id}?orderId=${order.id}#reviews`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 text-[10px] font-bold shrink-0 transition"
                              >
                                <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                                <span>Opinar</span>
                              </Link>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-800 font-medium">
                        {order.delivery_notes || 'Despacho de Productos LogiTrack Express'}
                      </p>
                    )}
                    {order.total_amount && Number(order.total_amount) > 0 && (
                      <span className="text-emerald-700 font-bold text-xs mt-1 block">
                        Total Pagado: ${Number(order.total_amount).toFixed(2)}
                      </span>
                    )}
                  </div>

                  <div className="p-3 bg-white/80 rounded-2xl border border-slate-200/70">
                    <span className="text-slate-400 font-semibold block mb-1">Dirección de Entrega:</span>
                    <div className="flex items-start gap-1.5 text-slate-800 font-medium">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>{order.delivery_address}</span>
                    </div>
                  </div>
                </div>

                {/* Footer de Acciones y Conductor */}
                <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-[11px] text-slate-500">
                    {order.driver_name ? (
                      <span>
                        Conductor asignado: <strong className="text-slate-800">{order.driver_name}</strong>
                      </span>
                    ) : (
                      <span className="text-slate-400 italic">En proceso de asignación a vehículo de reparto</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    {order.status === 'DELIVERED' ? (
                      <>
                        {!hasEvaluated && (
                          <button
                            onClick={() => updateFormState(order.id, { isOpen: !form.isOpen })}
                            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-xs"
                          >
                            <Star className="w-3.5 h-3.5 fill-current" />
                            <span>{form.isOpen ? 'Cerrar Evaluación' : 'Calificar Entrega'}</span>
                            {form.isOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                          </button>
                        )}
                        <Link
                          to={`/track/${order.tracking_number}`}
                          className="flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition shadow-2xs"
                        >
                          <span>Ver Historial</span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                        </Link>
                      </>
                    ) : (
                      <Link
                        to={`/track/${order.tracking_number}`}
                        className="flex items-center gap-1.5 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold transition shadow-xs"
                      >
                        <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                        <span>Rastrear en Vivo</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                </div>

                {/* Sección de Resolución de Disputa (Evidencia o Elección Reenvío / Reembolso) */}
                {order.dispute_status && order.dispute_status !== 'NONE' && order.dispute_status !== 'OPEN' && (
                  <div className="p-4 rounded-2xl bg-white border border-orange-200 space-y-3 text-xs shadow-2xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>
                          {order.dispute_status === 'AWAITING_CLIENT_CHOICE'
                            ? 'Tu reporte fue atendido en Almacén Central. Elige cómo deseas resolverlo:'
                            : order.dispute_status === 'RESOLVED_PROOF'
                              ? 'Caso Resuelto: Despacho verificó pruebas válidas de entrega (se retiró el reporte de 1★).'
                              : order.dispute_status === 'RESEND_REQUESTED'
                                ? 'Reenvío programado: Tu pedido volvió a cola de despacho.'
                                : 'Caso Resuelto: Reembolso aprobado.'}
                        </span>
                      </span>
                    </div>

                    {order.dispute_resolution_notes && (
                      <p className="text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        {order.dispute_resolution_notes}
                      </p>
                    )}

                    {order.dispute_proof_image && (
                      <div className="space-y-1">
                        <span className="text-[11px] font-bold text-slate-500 block">Prueba de Entrega Adjunta por Despacho:</span>
                        <img
                          src={order.dispute_proof_image}
                          alt="Prueba de entrega"
                          className="w-full max-w-sm h-40 object-cover rounded-xl border border-slate-200"
                        />
                      </div>
                    )}

                    {order.dispute_status === 'AWAITING_CLIENT_CHOICE' && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await api.post(`/orders/${order.id}/dispute/client-choice`, { choice: 'RESEND' });
                              if (res.success) loadOrders();
                            } catch (e) {
                              alert(e.message || 'No se pudo procesar tu elección.');
                            }
                          }}
                          className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-xs transition"
                        >
                          Solicitar Reenvío del Pedido
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await api.post(`/orders/${order.id}/dispute/client-choice`, { choice: 'REFUND' });
                              if (res.success) loadOrders();
                            } catch (e) {
                              alert(e.message || 'No se pudo procesar tu elección.');
                            }
                          }}
                          className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition"
                        >
                          Solicitar Reembolso Total
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Sección In-Line de Validación y Calificación para Entregados o Resueltos */}
                {(order.status === 'DELIVERED' || ['RESOLVED_PROOF', 'RESEND_REQUESTED', 'REFUNDED', 'EXPIRED_REFUND'].includes(order.dispute_status)) && (
                  <div className="pt-3 border-t border-slate-200/90">
                    {hasEvaluated && !form.isOpen ? (
                      <div className="p-4 bg-white/95 border border-emerald-200 rounded-2xl space-y-2 text-xs shadow-2xs">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="font-bold flex items-center gap-1.5">
                            {order.is_disputed ? (
                              <>
                                <ShieldAlert className="w-4 h-4 text-rose-600" />
                                <span className="text-rose-700 font-bold">Reportado como NO Recibido (Auditoría Abierta)</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                <span className="text-emerald-800">
                                  {order.client_confirmed_received
                                    ? 'Confirmado personalmente por el titular'
                                    : 'Recibido por un tercero / familiar autorizado'}
                                </span>
                              </>
                            )}
                          </span>

                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                  key={star}
                                  className={`w-3.5 h-3.5 ${
                                    star <= (order.client_rating || 5)
                                      ? 'text-amber-400 fill-amber-400'
                                      : 'text-slate-200'
                                  }`}
                                />
                              ))}
                              <span className="text-slate-600 font-bold ml-1">
                                {order.client_rating || 5}/5
                              </span>
                            </div>

                            {['RESOLVED_PROOF', 'RESEND_REQUESTED', 'REFUNDED', 'EXPIRED_REFUND'].includes(order.dispute_status) && (
                              <button
                                type="button"
                                onClick={() => updateFormState(order.id, { isOpen: true, receptionType: 'SELF', rating: 5 })}
                                className="px-2.5 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 text-[11px] font-bold transition"
                              >
                                Cambiar Calificación
                              </button>
                            )}
                          </div>
                        </div>

                        {order.client_feedback && (
                          <p className="text-slate-600 italic bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                            "{order.client_feedback}"
                          </p>
                        )}
                      </div>
                    ) : (
                      form.isOpen && (
                        <div className="p-4 sm:p-5 bg-white border border-emerald-300 rounded-2xl space-y-4 shadow-sm animate-in fade-in duration-200">
                          <div>
                            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                              <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                              <span>Validación de Recepción y Calificación Rápida</span>
                            </h4>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Indica si recibiste el paquete conforme o reporta cualquier irregularidad sin salir de esta pantalla.
                            </p>
                          </div>

                          {/* 3 Opciones de Recepción */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                updateFormState(order.id, { receptionType: 'SELF', rating: form.rating === 1 ? 5 : form.rating });
                              }}
                              className={`p-2.5 rounded-xl border text-xs font-semibold text-left transition-all ${
                                form.receptionType === 'SELF'
                                  ? 'bg-orange-50 border-orange-500 text-orange-900 ring-2 ring-orange-100'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <span className="font-bold block flex items-center gap-1">
                                <Check className="w-3 h-3 text-orange-600" />
                                <span>Fui yo personalmente</span>
                              </span>
                              <span className="text-[10px] text-slate-500 font-normal">
                                Recibí conforme y reconozco la entrega.
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                updateFormState(order.id, { receptionType: 'THIRD_PARTY', rating: form.rating === 1 ? 5 : form.rating });
                              }}
                              className={`p-2.5 rounded-xl border text-xs font-semibold text-left transition-all ${
                                form.receptionType === 'THIRD_PARTY'
                                  ? 'bg-amber-50 border-amber-500 text-amber-900 ring-2 ring-amber-100'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <span className="font-bold block flex items-center gap-1">
                                <Package className="w-3 h-3 text-amber-600" />
                                <span>Tercero autorizado</span>
                              </span>
                              <span className="text-[10px] text-slate-500 font-normal">
                                Familiar o recepción en mi lugar.
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                updateFormState(order.id, { receptionType: 'NOT_RECEIVED', rating: 1 });
                              }}
                              className={`p-2.5 rounded-xl border text-xs font-semibold text-left transition-all ${
                                form.receptionType === 'NOT_RECEIVED'
                                  ? 'bg-rose-50 border-rose-500 text-rose-900 ring-2 ring-rose-200'
                                  : 'bg-white border-rose-200 text-rose-700 hover:bg-rose-50'
                              }`}
                            >
                              <span className="font-bold block flex items-center gap-1 text-rose-700">
                                <ShieldAlert className="w-3 h-3 text-rose-600" />
                                <span>¡NO lo recibí!</span>
                              </span>
                              <span className="text-[10px] text-rose-600/80 font-normal">
                                Desconozco la firma o el paquete.
                              </span>
                            </button>
                          </div>

                          {/* Estrellas (solo si no es disputa) */}
                          {form.receptionType !== 'NOT_RECEIVED' ? (
                            <div>
                              <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                                Calificación de atención del repartidor:
                              </label>
                              <div className="flex items-center gap-1.5">
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <button
                                    key={star}
                                    type="button"
                                    onClick={() => updateFormState(order.id, { rating: star })}
                                    className="p-1 hover:scale-110 transition-transform"
                                  >
                                    <Star
                                      className={`w-5 h-5 ${
                                        star <= form.rating
                                          ? 'text-amber-400 fill-amber-400'
                                          : 'text-slate-300'
                                      }`}
                                    />
                                  </button>
                                ))}
                                <span className="text-xs font-bold text-slate-700 ml-2">
                                  {form.rating} de 5 estrellas
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-900 space-y-1">
                              <span className="font-bold flex items-center gap-1 text-rose-700">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>Protocolo Forense por Firma Rechazada</span>
                              </span>
                              <p>
                                Al enviar este reporte, se generará una alarma roja inmediata en la central y en el terminal del chofer con orden de retorno inmediato.
                              </p>
                            </div>
                          )}

                          {/* Comentario */}
                          <div>
                            <textarea
                              rows={2}
                              value={form.feedback}
                              onChange={(e) => updateFormState(order.id, { feedback: e.target.value })}
                              placeholder={
                                form.receptionType === 'NOT_RECEIVED'
                                  ? 'Detalla qué ocurrió (ej: no estuve en casa a esa hora)...'
                                  : 'Escribe un breve comentario de la entrega (Opcional)...'
                              }
                              className={`w-full text-xs p-2.5 rounded-xl border focus:outline-hidden ${
                                form.receptionType === 'NOT_RECEIVED'
                                  ? 'border-rose-200 focus:border-rose-500'
                                  : 'border-slate-200 focus:border-orange-500'
                              }`}
                            />
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => updateFormState(order.id, { isOpen: false })}
                              className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSubmitInlineFeedback(order)}
                              disabled={form.isSubmitting}
                              className={`px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-1.5 ${
                                form.receptionType === 'NOT_RECEIVED'
                                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              }`}
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>{form.isSubmitting ? 'Guardando...' : form.receptionType === 'NOT_RECEIVED' ? 'Reportar Irregularidad' : 'Guardar Calificación'}</span>
                            </button>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}

              </div>
            );
          })
        )}
      </div>

    </div>
  );
};
