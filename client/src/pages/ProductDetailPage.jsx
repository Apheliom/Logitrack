import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams, useLocation, Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  ArrowLeft,
  Star,
  Plus,
  Minus,
  ShoppingBag,
  ShieldCheck,
  Truck,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  Package,
  Send,
  ThumbsUp
} from 'lucide-react';

const GUEST_CART_KEY = 'logitrack_guest_cart';

export const ProductDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const { user } = useAuth();
  const requestedOrderId = searchParams.get('orderId');

  const [product, setProduct] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [ratingBreakdown, setRatingBreakdown] = useState({ 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 });
  const [hasPurchased, setHasPurchased] = useState(false);
  const [canReview, setCanReview] = useState(false);
  const [reviewableOrders, setReviewableOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [qty, setQty] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState(false);

  // Formulario de reseña
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewMsg, setReviewMsg] = useState(null);

  const loadProduct = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get(`/products/${id}`);
      if (res.success && res.product) {
        setProduct(res.product);
        setReviews(res.reviews || []);
        setRatingBreakdown(res.rating_breakdown || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 });
        setHasPurchased(Boolean(res.has_purchased));
        setCanReview(Boolean(res.can_review));
        setReviewableOrders(res.reviewable_orders || []);
      } else {
        setError('Producto no encontrado.');
      }
    } catch (err) {
      setError(err.message || 'No se pudo cargar la ficha del producto.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProduct();
  }, [id, user?.id]);

  useEffect(() => {
    if (!loading && location.hash === '#reviews') {
      const el = document.getElementById('reviews');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [loading, location.hash]);

  const handleAddToCart = async () => {
    if (!product || product.stock <= 0) return;
    const safeQty = Math.min(product.stock, Math.max(1, qty));

    if (user) {
      try {
        await api.post('/cart/items', { product_id: product.id, quantity: safeQty, mode: 'add' });
      } catch (err) {
        alert(err.message || 'Error al agregar al carrito.');
        return;
      }
    } else {
      try {
        const saved = localStorage.getItem(GUEST_CART_KEY);
        const parsed = saved ? JSON.parse(saved) : {};
        const nextQty = Math.min(product.stock, (parsed[product.id] || 0) + safeQty);
        parsed[product.id] = nextQty;
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(parsed));
      } catch (_) {}
    }

    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 2200);
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    setReviewMsg(null);
    if (!comment.trim()) return;
    setSubmittingReview(true);
    try {
      const chosenOrder =
        reviewableOrders.find((o) => String(o.order_id) === String(requestedOrderId)) ||
        reviewableOrders[0];
      const res = await api.post(`/products/${id}/reviews`, {
        rating,
        comment,
        order_id: chosenOrder?.order_id || undefined
      });
      if (res.success) {
        setComment('');
        setRating(5);
        setReviewMsg({ type: 'success', text: 'Tu comentario y calificación han sido publicados.' });
        await loadProduct();
      }
    } catch (err) {
      setReviewMsg({ type: 'error', text: err.message || 'No se pudo publicar la reseña.' });
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleToggleLike = async (reviewId) => {
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(`/store/product/${id}#reviews`)}`);
      return;
    }
    try {
      const res = await api.post(`/products/${id}/reviews/${reviewId}/like`, {});
      if (res.success) {
        setReviews((prev) =>
          prev.map((r) =>
            r.id === reviewId
              ? { ...r, liked_by_me: res.liked, likes_count: res.likes_count }
              : r
          )
        );
      }
    } catch (_) {}
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="h-8 w-44 bg-slate-200 rounded-xl animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="h-96 bg-slate-200 rounded-3xl animate-pulse" />
          <div className="h-96 bg-slate-200 rounded-3xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-xl font-bold text-slate-900">{error || 'Producto no disponible'}</h2>
        <Link
          to="/store"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 text-white text-xs font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver a Tienda Express</span>
        </Link>
      </div>
    );
  }

  const outOfStock = product.stock <= 0;
  const lowStock = !outOfStock && product.stock <= (product.min_stock ?? 5);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
      {/* Navegación superior */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/store')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:border-orange-300 text-xs font-bold text-slate-700 hover:text-orange-600 shadow-2xs transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver a Tienda Express</span>
        </button>

        <Link
          to="/store"
          className="text-xs font-semibold text-slate-500 hover:text-orange-600 transition"
        >
          Catálogo / {product.category}
        </Link>
      </div>

      {/* Ficha Principal en 2 Columnas */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 shadow-card grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Columna Imagen */}
        <div className="lg:col-span-6 space-y-3">
          <div className="relative rounded-3xl overflow-hidden bg-slate-100 border border-slate-200 aspect-square sm:aspect-[4/3]">
            <img
              src={product.image_url}
              alt={product.name}
              className="w-full h-full object-cover"
            />
            <span className="absolute top-4 left-4 px-3 py-1 rounded-full bg-white/95 backdrop-blur-xs text-xs font-bold text-slate-800 border border-slate-200 shadow-xs">
              {product.category}
            </span>
            {product.sku && (
              <span className="absolute bottom-4 left-4 px-3 py-1 rounded-full bg-slate-950/80 text-white text-[11px] font-mono">
                SKU: {product.sku}
              </span>
            )}
          </div>
        </div>

        {/* Columna Info & Compra */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {outOfStock ? (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                  Agotado temporalmente
                </span>
              ) : lowStock ? (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                  Últimas {product.stock} unidades disponibles
                </span>
              ) : (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  En stock ({product.stock} uds.)
                </span>
              )}

              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-orange-50 text-orange-700 border border-orange-200 text-xs font-bold">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                <span>{Number(product.avg_rating || 0).toFixed(1)}</span>
                <span className="text-orange-500 font-normal">({product.review_count || 0} reseñas)</span>
              </span>

              {product.total_sold > 0 && (
                <span className="text-xs text-slate-500 font-medium">
                  · {product.total_sold} vendidos
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight leading-tight">
              {product.name}
            </h1>

            <div className="flex items-baseline gap-3">
              <span className="text-3xl sm:text-4xl font-black text-orange-600 font-mono tabular-nums">
                ${Number(product.price).toFixed(2)}
              </span>
              <span className="text-xs font-semibold text-slate-400 uppercase">USD · Precio final</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Descripción y Detalles</h3>
            <p className="text-sm text-slate-700 leading-relaxed">{product.description}</p>
          </div>

          {/* Selector de Cantidad + Agregar al Carrito */}
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 bg-slate-100 border border-slate-200 rounded-2xl p-1.5">
                <button
                  type="button"
                  disabled={outOfStock || qty <= 1}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="w-9 h-9 rounded-xl bg-white text-slate-700 hover:text-rose-600 disabled:opacity-40 flex items-center justify-center shadow-2xs transition"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-9 text-center text-sm font-bold text-slate-900 tabular-nums">{qty}</span>
                <button
                  type="button"
                  disabled={outOfStock || qty >= product.stock}
                  onClick={() => setQty((q) => Math.min(product.stock, q + 1))}
                  className="w-9 h-9 rounded-xl bg-orange-600 text-white hover:bg-orange-700 disabled:opacity-40 flex items-center justify-center shadow-2xs transition"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock}
                onClick={handleAddToCart}
                className="flex-1 min-w-[200px] py-3.5 px-6 rounded-2xl bg-orange-600 hover:bg-orange-700 disabled:bg-slate-300 text-white text-xs font-bold uppercase tracking-wider shadow-sm transition flex items-center justify-center gap-2"
              >
                {addedFeedback ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Agregado al Carrito</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4" />
                    <span>{outOfStock ? 'Sin Stock' : `Agregar al Carrito · $${(product.price * qty).toFixed(2)}`}</span>
                  </>
                )}
              </button>
            </div>

            {addedFeedback && (
              <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                <span className="font-semibold">Producto añadido correctamente.</span>
                <Link to="/store" className="font-bold underline hover:text-emerald-950">
                  Ir a Tienda / Carrito
                </Link>
              </div>
            )}
          </div>

          {/* Garantías Express */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div className="p-3.5 rounded-2xl border border-slate-200 bg-white flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <div className="font-bold text-slate-900">Despacho GPS en Vivo</div>
                <div className="text-slate-500">Seguimiento minuto a minuto</div>
              </div>
            </div>
            <div className="p-3.5 rounded-2xl border border-slate-200 bg-white flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <div className="font-bold text-slate-900">Entrega Verificada</div>
                <div className="text-slate-500">Firma digital y respaldo</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sección de Reseñas y Comentarios de Compradores */}
      <div id="reviews" className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 shadow-card space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-orange-600" />
              <span>Opiniones de Clientes Compradores</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Comentarios verificados (1 reseña por cada compra realizada en Tienda Express).
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 bg-orange-50/70 border border-orange-200/70 p-4 rounded-2xl">
            <div className="flex items-center gap-3">
              <span className="text-3xl font-black text-orange-600 font-mono">
                {Number(product.avg_rating || 0).toFixed(1)}
              </span>
              <div className="text-xs">
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-3.5 h-3.5 ${
                        s <= Math.round(product.avg_rating || 0)
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-300'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-slate-600 font-semibold">{reviews.length} reseñas</span>
              </div>
            </div>

            <div className="space-y-1 min-w-[150px] border-t sm:border-t-0 sm:border-l border-orange-200/80 pt-2 sm:pt-0 sm:pl-4">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = ratingBreakdown[star] || 0;
                const pct = reviews.length > 0 ? Math.round((count / reviews.length) * 100) : 0;
                return (
                  <div key={star} className="flex items-center gap-2 text-[10px]">
                    <span className="w-5 font-bold text-slate-600">{star}★</span>
                    <div className="flex-1 h-1.5 rounded-full bg-white overflow-hidden border border-orange-100">
                      <div className="h-full bg-amber-400 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-5 text-right text-slate-500 font-mono">{count}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Formulario / Estado de Reseña */}
          <div className="lg:col-span-5">
            {canReview ? (
              <form
                onSubmit={handleReviewSubmit}
                className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4"
              >
                <h3 className="text-sm font-bold text-slate-900">Deja tu opinión como comprador</h3>

                {reviewMsg && (
                  <div
                    className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
                      reviewMsg.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                  >
                    {reviewMsg.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{reviewMsg.text}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Calificación</label>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRating(n)}
                        className="p-1.5 rounded-lg hover:bg-white transition"
                      >
                        <Star
                          className={`w-6 h-6 ${
                            n <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Tu comentario</label>
                  <textarea
                    rows={3}
                    required
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="¿Qué te pareció la calidad, empaque y entrega del producto?"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm outline-none focus:border-orange-500 resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingReview}
                  className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold uppercase tracking-wider transition flex items-center justify-center gap-2"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submittingReview ? 'Publicando...' : 'Publicar Reseña'}</span>
                </button>
              </form>
            ) : (
              <div className="p-5 rounded-2xl bg-orange-50/60 border border-orange-200/80 space-y-2 text-xs text-slate-700">
                <div className="font-bold text-slate-900 flex items-center gap-2">
                  <Package className="w-4 h-4 text-orange-600" />
                  <span>Reseñas exclusivas para compradores</span>
                </div>
                <p>
                  {!user
                    ? 'Inicia sesión con la cuenta con la que realizaste tu compra para dejar tu reseña.'
                    : hasPurchased
                      ? 'Ya calificaste este producto para tus compras registradas (solo se permite 1 reseña por cada compra).'
                      : 'Para garantizar opiniones reales, solo los clientes que hayan comprado este producto pueden publicar un comentario.'}
                </p>
                {!user && (
                  <Link
                    to={`/login?redirect=${encodeURIComponent(`/store/product/${id}`)}`}
                    className="inline-block mt-1 font-bold text-orange-600 hover:underline"
                  >
                    Iniciar sesión →
                  </Link>
                )}
              </div>
            )}
          </div>

          {/* Lista de Comentarios */}
          <div className="lg:col-span-7 space-y-3">
            {reviews.length === 0 ? (
              <div className="p-8 rounded-2xl border border-dashed border-slate-200 text-center text-xs text-slate-500">
                Este producto aún no tiene reseñas. Sé el primero en comprarlo y compartir tu experiencia.
              </div>
            ) : (
              reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-full overflow-hidden bg-orange-100 text-orange-700 font-bold text-xs flex items-center justify-center shrink-0">
                        {rev.author_avatar ? (
                          <img src={rev.author_avatar} alt={rev.author_name} className="w-full h-full object-cover object-center block" />
                        ) : (
                          rev.author_name?.charAt(0)?.toUpperCase() || 'C'
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900">{rev.author_name}</span>
                          {rev.verified_purchase && (
                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              <CheckCircle2 className="w-2.5 h-2.5" />
                              <span>Compra Verificada</span>
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-0.5 mt-0.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-3 h-3 ${
                                s <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono">
                      {new Date(rev.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{rev.comment}</p>
                  <div className="pt-1 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => handleToggleLike(rev.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[11px] font-bold border transition ${
                        rev.liked_by_me
                          ? 'bg-orange-50 border-orange-300 text-orange-700'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-orange-50/50 hover:text-orange-700'
                      }`}
                    >
                      <ThumbsUp className={`w-3 h-3 ${rev.liked_by_me ? 'fill-orange-600 text-orange-600' : ''}`} />
                      <span>Útil ({rev.likes_count || 0})</span>
                    </button>
                    {rev.tracking_number && (
                      <span className="text-[10px] font-mono text-slate-400">
                        Compra {rev.tracking_number}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
