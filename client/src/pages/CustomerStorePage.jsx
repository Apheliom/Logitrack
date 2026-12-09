import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { CartDrawerModal } from '../components/Store/CartDrawerModal';
import {
  ShoppingBag,
  Plus,
  Minus,
  MapPin,
  ArrowRight,
  Sparkles,
  Crosshair,
  Star,
  Flame,
  Navigation,
  Eye,
  LogIn,
  Search,
  ShieldCheck,
  Truck
} from 'lucide-react';

const GUEST_CART_KEY = 'logitrack_guest_cart';

export const CustomerStorePage = () => {
  const { user } = useAuth();
  const { socket } = useSocket();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [cartItems, setCartItems] = useState([]); // [{ product_id, quantity, name, price, image_url, ... }]
  const [guestCartMap, setGuestCartMap] = useState(() => {
    try {
      const saved = localStorage.getItem(GUEST_CART_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [sortBy, setSortBy] = useState('FEATURED');
  const [loading, setLoading] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [error, setError] = useState(null);
  const [catalogStats, setCatalogStats] = useState(null);
  const [gmapStatus, setGmapStatus] = useState(false);

  // Formulario del cliente (dirección bloqueada: solo desde ubicación automática o enlace Maps)
  const [customerData, setCustomerData] = useState({
    client_name: user?.full_name || '',
    client_phone: user?.phone || '+58 414 456 7890',
    delivery_address: '',
    dest_lat: '',
    dest_lng: '',
    priority: 'NORMAL'
  });

  useEffect(() => {
    if (user) {
      setCustomerData((prev) => ({
        ...prev,
        client_name: prev.client_name || user.full_name || '',
        client_phone: prev.client_phone || user.phone || '',
        delivery_address: prev.delivery_address || user.default_address || ''
      }));
    }
  }, [user]);

  const fetchProductsAndStats = async () => {
    try {
      setLoadingProducts(true);
      const [prodRes, statsRes] = await Promise.all([
        api.get('/products'),
        api.get('/orders/store/product-stats').catch(() => ({ success: false }))
      ]);
      if (prodRes.success) {
        setProducts(prodRes.products || []);
      }
      if (statsRes.success && statsRes.stats) {
        setCatalogStats(statsRes.stats);
      }
    } catch (err) {
      console.error('[CustomerStorePage Error]', err);
    } finally {
      setLoadingProducts(false);
    }
  };

  const syncCartFromBackend = async () => {
    if (!user) return;
    try {
      // Si el usuario tenía ítems como invitado antes de autenticarse, fusionarlos a su carrito de BD
      const savedGuest = localStorage.getItem(GUEST_CART_KEY);
      if (savedGuest) {
        try {
          const parsed = JSON.parse(savedGuest);
          const entries = Object.entries(parsed).filter(([, q]) => q > 0);
          for (const [productId, quantity] of entries) {
            await api.post('/cart/items', { product_id: productId, quantity, mode: 'add' }).catch(() => {});
          }
          localStorage.removeItem(GUEST_CART_KEY);
          setGuestCartMap({});
        } catch (_) {}
      }

      const res = await api.get('/cart');
      if (res.success) {
        const mergedItems = res.items || [];
        setCartItems(mergedItems);
        if (searchParams.get('checkout') === '1') {
          if (mergedItems.length > 0) {
            setCheckoutOpen(true);
          }
          setSearchParams({}, { replace: true });
        }
      }
    } catch (err) {
      console.warn('[Cart Sync Warning]', err.message);
    }
  };

  useEffect(() => {
    fetchProductsAndStats();
  }, []);

  useEffect(() => {
    if (user) {
      syncCartFromBackend();
    }
  }, [user?.id]);

  // Refrescar catálogo en tiempo real si Admin crea, edita o desactiva un producto
  useEffect(() => {
    if (!socket) return;
    const handleCatalogUpdate = () => {
      fetchProductsAndStats();
      if (user) syncCartFromBackend();
    };
    socket.on('catalog:updated', handleCatalogUpdate);
    return () => {
      socket.off('catalog:updated', handleCatalogUpdate);
    };
  }, [socket, user?.id]);

  // Para usuarios invitados, construir vista normalizada del carrito desde guestCartMap + products
  const resolvedCartItems = useMemo(() => {
    if (user) {
      return cartItems;
    }
    return Object.entries(guestCartMap)
      .filter(([, qty]) => qty > 0)
      .map(([productId, quantity]) => {
        const prod = products.find((p) => p.id === productId);
        if (!prod) return null;
        return {
          product_id: prod.id,
          quantity,
          name: prod.name,
          category: prod.category,
          price: Number(prod.price),
          description: prod.description,
          image_url: prod.image_url,
          stock: prod.stock,
          subtotal: Number((Number(prod.price) * quantity).toFixed(2))
        };
      })
      .filter(Boolean);
  }, [user, cartItems, guestCartMap, products]);

  const cartQtyMap = useMemo(() => {
    const map = {};
    for (const item of resolvedCartItems) {
      map[item.product_id] = item.quantity;
    }
    return map;
  }, [resolvedCartItems]);

  const totalItems = resolvedCartItems.reduce((sum, it) => sum + it.quantity, 0);
  const totalPrice = resolvedCartItems.reduce((sum, it) => sum + Number(it.price) * it.quantity, 0);

  const persistGuestCart = (nextMap) => {
    setGuestCartMap(nextMap);
    try {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(nextMap));
    } catch (_) {}
  };

  const addToCart = async (productId, qtyToAdd = 1) => {
    if (user) {
      try {
        const res = await api.post('/cart/items', {
          product_id: productId,
          quantity: qtyToAdd,
          mode: 'add'
        });
        if (res.success) {
          setCartItems(res.items || []);
        }
      } catch (err) {
        alert('Error al guardar producto en tu carrito: ' + err.message);
      }
    } else {
      const next = {
        ...guestCartMap,
        [productId]: (guestCartMap[productId] || 0) + qtyToAdd
      };
      persistGuestCart(next);
    }
  };

  const setCartItemQuantity = async (productId, newQty) => {
    if (newQty <= 0) {
      return removeCartItem(productId);
    }
    if (user) {
      try {
        const res = await api.post('/cart/items', {
          product_id: productId,
          quantity: newQty,
          mode: 'set'
        });
        if (res.success) {
          setCartItems(res.items || []);
        }
      } catch (err) {
        alert('Error al actualizar cantidad: ' + err.message);
      }
    } else {
      const next = { ...guestCartMap, [productId]: newQty };
      persistGuestCart(next);
    }
  };

  const removeCartItem = async (productId) => {
    if (user) {
      try {
        const res = await api.delete(`/cart/items/${productId}`);
        if (res.success) {
          setCartItems(res.items || []);
        }
      } catch (err) {
        alert('Error al quitar producto del carrito: ' + err.message);
      }
    } else {
      const next = { ...guestCartMap };
      delete next[productId];
      persistGuestCart(next);
    }
  };

  const clearEntireCart = async () => {
    if (user) {
      try {
        const res = await api.delete('/cart');
        if (res.success) {
          setCartItems([]);
        }
      } catch (err) {
        alert('Error al vaciar el carrito: ' + err.message);
      }
    } else {
      persistGuestCart({});
    }
  };

  // Geolocation API + Geocodificación inversa automática para rellenar dirección sin escritura manual
  const handleDetectGPS = () => {
    if (!navigator.geolocation) {
      alert('Tu navegador no admite geolocalización.');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const latStr = latitude.toFixed(6);
        const lngStr = longitude.toFixed(6);
        let resolvedAddress = `Ubicación Verificada (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`;

        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 2500);
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=17&addressdetails=1`,
            { signal: controller.signal }
          );
          clearTimeout(timer);
          if (geoRes.ok) {
            const geoJson = await geoRes.json();
            if (geoJson?.display_name) {
              resolvedAddress = geoJson.display_name.split(',').slice(0, 3).join(',').trim();
            }
          }
        } catch (_) {}

        setCustomerData((prev) => ({
          ...prev,
          dest_lat: latStr,
          dest_lng: lngStr,
          delivery_address: resolvedAddress
        }));
        setGmapStatus(true);
        setLocatingGps(false);
      },
      (err) => {
        console.warn('GPS Error:', err.message);
        alert('No se pudo obtener tu ubicación automática. Activa el GPS o pega un enlace/coordenadas de Google Maps.');
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleGoogleMapsInputChange = (e) => {
    const val = e.target.value.trim();
    if (!val) {
      setGmapStatus(false);
      return;
    }

    const coordRegex = /@?(-?\d+\.\d{3,})\s*,\s*(-?\d+\.\d{3,})/;
    let match = val.match(coordRegex);

    if (!match) {
      const qRegex = /[?&]q=(-?\d+\.\d{3,}),(-?\d+\.\d{3,})/;
      match = val.match(qRegex);
    }

    if (!match) {
      const dRegex = /!3d(-?\d+\.\d{3,})!4d(-?\d+\.\d{3,})/;
      match = val.match(dRegex);
    }

    if (match) {
      const lat = parseFloat(match[1]);
      const lng = parseFloat(match[2]);
      setCustomerData((prev) => ({
        ...prev,
        dest_lat: lat.toFixed(6),
        dest_lng: lng.toFixed(6),
        delivery_address: `Pin Google Maps Verificado (${lat.toFixed(5)}, ${lng.toFixed(5)})`
      }));
      setGmapStatus(true);
    } else {
      setGmapStatus(false);
    }
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (!user) {
      setCheckoutOpen(false);
      navigate('/login?redirect=/store&checkout=1');
      return;
    }
    if (totalItems === 0) {
      alert('Agrega al menos un producto a tu carrito de compras.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const detailedItems = resolvedCartItems.map((it) => ({
        id: it.product_id,
        name: it.name,
        category: it.category || 'General',
        price: Number(it.price) || 0,
        quantity: it.quantity
      }));

      const summaryItems = detailedItems.map((item) => `${item.quantity}x ${item.name}`).join(', ');

      const payload = {
        client_name: customerData.client_name || 'Cliente Registrado',
        client_phone: customerData.client_phone,
        delivery_address: customerData.delivery_address,
        dest_lat: parseFloat(customerData.dest_lat),
        dest_lng: parseFloat(customerData.dest_lng),
        priority: customerData.priority,
        total_amount: Number(totalPrice.toFixed(2)),
        order_items: detailedItems,
        from_cart: true,
        delivery_notes: `Pedido Express Tienda: ${summaryItems} (Total: $${totalPrice.toFixed(2)})`
      };

      const res = await api.post('/orders', payload);

      if (res.success && res.order) {
        setCartItems([]);
        localStorage.removeItem(GUEST_CART_KEY);
        setGuestCartMap({});
        setCheckoutOpen(false);
        if (user && user.role === 'CLIENT') {
          navigate('/client/my-orders');
        } else {
          navigate(`/track/${res.order.tracking_number}`);
        }
      } else {
        throw new Error(res.message || 'Error al procesar el pedido.');
      }
    } catch (err) {
      setError(err.message || 'Error al enviar pedido.');
    } finally {
      setLoading(false);
    }
  };

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean));
    return ['ALL', ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = products.filter((p) => {
      if (selectedCategory !== 'ALL' && p.category !== selectedCategory) return false;
      if (q) {
        const hay = `${p.name} ${p.category} ${p.description} ${p.sku || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'PRICE_ASC') {
      list = [...list].sort((a, b) => Number(a.price) - Number(b.price));
    } else if (sortBy === 'PRICE_DESC') {
      list = [...list].sort((a, b) => Number(b.price) - Number(a.price));
    }
    return list;
  }, [products, searchQuery, selectedCategory, sortBy]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Hero Banner Naranja Express */}
      <div className="relative overflow-hidden bg-slate-950 text-white border border-slate-800 rounded-3xl p-6 sm:p-9 shadow-elevated flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div
          className="absolute inset-0 opacity-30 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(circle at 85% 20%, rgba(249,115,22,0.55), transparent 52%), radial-gradient(circle at 12% 85%, rgba(234,88,12,0.35), transparent 45%)'
          }}
        />
        <div className="relative z-10 max-w-2xl space-y-2.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/20 border border-orange-400/30 text-orange-200 text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5 text-orange-400" />
            <span>Tienda Express · Despacho GPS en Tiempo Real</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Catálogo Oficial LogiTrack
          </h1>
          <p className="text-xs sm:text-sm text-slate-300">
            Stock en vivo descontado al instante, reseñas verificadas de compradores y entrega protegida con firma digital.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-orange-400" />
              <span>Rastreo GPS minuto a minuto</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Carrito sincronizado con tu cuenta</span>
            </span>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          {!user && (
            <Link
              to="/login?redirect=/store"
              className="flex items-center gap-2 px-4 py-3 bg-white/10 hover:bg-white/20 border border-white/15 text-white rounded-2xl font-bold text-xs sm:text-sm transition"
            >
              <LogIn className="w-4 h-4 text-orange-400" />
              <span>Iniciar Sesión</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex items-center gap-2.5 px-5 py-3 bg-orange-600 hover:bg-orange-500 text-white rounded-2xl font-bold text-xs sm:text-sm shadow-sm transition"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Mi Carrito ({totalItems})</span>
            {totalPrice > 0 && (
              <span className="bg-slate-950/35 px-2 py-0.5 rounded-lg text-xs font-mono font-bold">
                ${totalPrice.toFixed(2)}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Barra de Búsqueda, Categorías y Ordenamiento */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-card space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar productos por nombre, categoría o descripción..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 text-xs sm:text-sm outline-none transition"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 outline-none focus:border-orange-500"
          >
            <option value="FEATURED">Orden: Destacados</option>
            <option value="PRICE_ASC">Precio: Menor a Mayor</option>
            <option value="PRICE_DESC">Precio: Mayor a Menor</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
                selectedCategory === cat
                  ? 'bg-orange-600 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-orange-50 hover:text-orange-700'
              }`}
            >
              {cat === 'ALL' ? 'Todos los productos' : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Products Grid */}
      {loadingProducts ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white border border-slate-200 rounded-3xl h-80 animate-pulse" />
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center text-slate-500 text-sm">
          No encontramos productos que coincidan con tu búsqueda.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {filteredProducts.map((product) => {
            const qty = cartQtyMap[product.id] || 0;
            const outOfStock = (product.stock ?? 0) <= 0;
            const lowStock = !outOfStock && (product.stock ?? 0) <= (product.min_stock ?? 5);

            return (
              <div
                key={product.id}
                className="bg-white border border-slate-200/90 rounded-3xl overflow-hidden shadow-card flex flex-col justify-between hover:border-orange-300 hover:shadow-elevated transition-all group"
              >
                <div>
                  {/* Product Image (navega al módulo de Detalle de Producto) */}
                  <div
                    onClick={() => navigate(`/store/product/${product.id}`)}
                    className="h-52 w-full overflow-hidden bg-slate-100 relative cursor-pointer"
                  >
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                    <div className="absolute top-3 left-3 bg-white/95 backdrop-blur-xs px-2.5 py-1 rounded-full text-[10px] font-bold text-slate-700 border border-slate-200/80 shadow-2xs">
                      {product.category}
                    </div>

                    {catalogStats?.topSellingId === product.id && Number(catalogStats?.topSellingUnits) > 0 ? (
                      <div className="absolute top-3 right-3 bg-amber-500 text-white px-2.5 py-1 rounded-full text-[10px] font-bold shadow-xs flex items-center gap-1">
                        <Flame className="w-3 h-3 fill-current" />
                        <span>Más Vendido</span>
                      </div>
                    ) : catalogStats?.recommendedId === product.id ? (
                      <div className="absolute top-3 right-3 bg-emerald-600 text-white px-2.5 py-1 rounded-full text-[10px] font-bold shadow-xs flex items-center gap-1">
                        <Star className="w-3 h-3 fill-current" />
                        <span>Recomendado</span>
                      </div>
                    ) : null}

                    <span className="absolute bottom-3 right-3 bg-slate-950/80 text-white text-[10px] font-semibold px-3 py-1 rounded-full flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Eye className="w-3 h-3" />
                      <span>Ver Detalles</span>
                    </span>
                  </div>

                  {/* Details */}
                  <div className="p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{Number(product.avg_rating || 0).toFixed(1)}</span>
                        <span className="text-slate-400 font-normal">({product.review_count || 0})</span>
                      </span>

                      {outOfStock ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                          Agotado
                        </span>
                      ) : lowStock ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                          Últimas {product.stock} uds.
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Disponible ({product.stock})
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(`/store/product/${product.id}`)}
                      className="font-bold text-slate-900 hover:text-orange-600 text-base leading-snug text-left transition block"
                    >
                      {product.name}
                    </button>
                    <p className="text-xs text-slate-500 line-clamp-2">{product.description}</p>
                  </div>
                </div>

                {/* Price & Add to Cart */}
                <div className="p-5 pt-0 flex items-center justify-between border-t border-slate-100 mt-1">
                  <div className="pt-3">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Precio</span>
                    <span className="text-xl font-black text-slate-900 font-mono tabular-nums">
                      ${Number(product.price).toFixed(2)}
                    </span>
                  </div>

                  <div className="pt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/store/product/${product.id}`)}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-orange-50 hover:border-orange-200 hover:text-orange-700 text-xs font-semibold transition flex items-center gap-1"
                      title="Ver ficha completa y comentarios"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Detalles</span>
                    </button>

                    {qty === 0 ? (
                      <button
                        type="button"
                        disabled={outOfStock}
                        onClick={() => addToCart(product.id, 1)}
                        className="flex items-center gap-1.5 px-4 py-2 bg-orange-600 hover:bg-orange-700 disabled:bg-slate-300 text-white rounded-xl text-xs font-bold transition shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{outOfStock ? 'Agotado' : 'Agregar'}</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2 bg-slate-100 border border-slate-200 rounded-xl p-1">
                        <button
                          type="button"
                          onClick={() => setCartItemQuantity(product.id, qty - 1)}
                          className="w-7 h-7 flex items-center justify-center rounded-lg bg-white text-slate-700 hover:text-rose-600 transition shadow-2xs"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-bold text-slate-900 w-5 text-center tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          disabled={qty >= product.stock}
                          onClick={() => setCartItemQuantity(product.id, qty + 1)}
                          className="w-7 h-7 flex items-center justify-center rounded-lg bg-orange-600 text-white hover:bg-orange-700 disabled:opacity-40 transition shadow-2xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Módulo Dedicado del Carrito Persistente */}
      <CartDrawerModal
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cartItems={resolvedCartItems}
        totalItems={totalItems}
        totalPrice={totalPrice}
        isAuthenticated={!!user}
        onUpdateQty={setCartItemQuantity}
        onRemoveItem={removeCartItem}
        onClearCart={clearEntireCart}
        onProceedToCheckout={() => {
          setCartOpen(false);
          if (!user) {
            navigate('/login?redirect=/store&checkout=1');
            return;
          }
          setCheckoutOpen(true);
        }}
        onInspectProduct={(item) => {
          setCartOpen(false);
          navigate(`/store/product/${item.product_id}`);
        }}
      />

      {/* Checkout Modal (Dirección GPS y Confirmación de Pedido) */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 max-h-[92dvh] overflow-y-auto">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-slate-900 text-lg">Confirmar Pedido</h2>
                <p className="text-xs text-slate-500">Completa tu dirección con GPS para el despacho</p>
              </div>
              <button
                onClick={() => setCheckoutOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-sm font-semibold p-1"
              >
                Cerrar
              </button>
            </div>

            <form onSubmit={handlePlaceOrder} className="p-6 space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  {error}
                </div>
              )}

              {/* Items Summary */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2">
                <div className="text-xs font-bold text-slate-800 flex justify-between">
                  <span>Productos ({totalItems}):</span>
                  <span className="text-sm font-mono text-orange-600">${totalPrice.toFixed(2)} USD</span>
                </div>
                <div className="text-[11px] text-slate-500 max-h-24 overflow-y-auto space-y-1">
                  {resolvedCartItems.map((it) => (
                    <div key={it.product_id} className="flex justify-between">
                      <span>{it.quantity}x {it.name}</span>
                      <span>${(Number(it.price) * it.quantity).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Contact Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tu Nombre *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Ana Gómez"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-xs focus:outline-none focus:border-orange-500"
                    value={customerData.client_name}
                    onChange={(e) => setCustomerData({ ...customerData, client_name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Teléfono Celular *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="+58 414 000 0000"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-xs focus:outline-none focus:border-orange-500"
                    value={customerData.client_phone}
                    onChange={(e) => setCustomerData({ ...customerData, client_phone: e.target.value })}
                  />
                </div>
              </div>

              {/* Ubicación Automática (Sin escritura manual de dirección) */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-rose-500" />
                    <span>Ubicación Exacta de Entrega *</span>
                  </label>
                  {customerData.dest_lat && customerData.dest_lng && (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                      Ubicación validada
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleDetectGPS}
                  disabled={locatingGps}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-3 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold transition shadow-xs disabled:opacity-60"
                >
                  <Navigation className={`w-4 h-4 ${locatingGps ? 'animate-spin' : ''}`} />
                  <span>{locatingGps ? 'Obteniendo ubicación exacta...' : 'Obtener Ubicación Automática'}</span>
                </button>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Dirección Rellenada Automáticamente (Solo Lectura)
                  </label>
                  <input
                    type="text"
                    readOnly
                    required
                    placeholder="Pulsa el botón superior para rellenar tu ubicación"
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-slate-700 text-xs font-medium cursor-not-allowed focus:outline-none"
                    value={customerData.delivery_address}
                  />
                </div>

                <div className="pt-1">
                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                    O pega un enlace / coordenadas de Google Maps:
                  </label>
                  <input
                    type="text"
                    placeholder="https://maps.google.com/... o 10.0512, -69.3241"
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 text-xs focus:ring-1 focus:ring-orange-500 focus:outline-none placeholder:text-slate-400 font-mono"
                    onChange={handleGoogleMapsInputChange}
                  />
                </div>

                <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono pt-0.5">
                  <span>Lat: {customerData.dest_lat || 'Pendiente'}</span>
                  <span>Lng: {customerData.dest_lng || 'Pendiente'}</span>
                </div>
              </div>

              {/* Priority */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Prioridad del Despacho
                </label>
                <select
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-xs focus:outline-none focus:border-orange-500"
                  value={customerData.priority}
                  onChange={(e) => setCustomerData({ ...customerData, priority: e.target.value })}
                >
                  <option value="NORMAL">Estándar (Despacho en ruta)</option>
                  <option value="URGENT">Urgente Express (Prioridad Máxima)</option>
                </select>
              </div>

              {/* Submit CTA */}
              <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  Seguir Comprando
                </button>
                <button
                  type="submit"
                  disabled={loading || totalItems === 0 || !customerData.dest_lat || !customerData.dest_lng || !customerData.delivery_address}
                  className="flex items-center gap-1.5 px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold shadow-xs transition disabled:opacity-50"
                >
                  <span>{loading ? 'Confirmando...' : 'Confirmar Pedido y Rastrear'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
