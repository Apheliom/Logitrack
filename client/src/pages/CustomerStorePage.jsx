import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { ProductDetailModal } from '../components/Store/ProductDetailModal';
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
  Database,
  LogIn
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

  const [selectedProduct, setSelectedProduct] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header Store Banner */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-10 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-50 border border-orange-200/70 text-orange-700 text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5 text-orange-600" />
            <span>Tienda Express · Carrito Guardado en Tiempo Real</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Catálogo Oficial de Productos
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Haz clic en cualquier producto para ver su ficha completa. Todo lo que agregues al carrito permanecerá guardado hasta que lo compres o decidas sacarlo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
          {!user && (
            <Link
              to="/login?redirect=/store"
              className="flex items-center gap-2 px-4 py-3.5 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-bold text-sm shadow-sm transition"
            >
              <LogIn className="w-4 h-4 text-orange-400" />
              <span>Iniciar Sesión</span>
            </Link>
          )}
          <button
            onClick={() => setCartOpen(true)}
            className="flex items-center gap-2.5 px-6 py-3.5 bg-orange-600 hover:bg-orange-700 text-white rounded-2xl font-bold text-sm shadow-sm transition"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Mi Carrito ({totalItems})</span>
            {totalPrice > 0 && (
              <span className="bg-orange-800 px-2 py-0.5 rounded-lg text-xs font-mono font-bold">
                ${totalPrice.toFixed(2)}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Estado de Persistencia del Carrito */}
      {totalItems > 0 && (
        <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-emerald-900">
          <div className="flex items-center gap-2 font-medium">
            <Database className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Tienes <strong>{totalItems}</strong> {totalItems === 1 ? 'producto guardado' : 'productos guardados'} en tu carrito ({user ? 'sincronizado en base de datos' : 'guardado localmente'}).
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="text-emerald-700 hover:text-emerald-900 font-bold underline self-start sm:self-auto"
          >
            Abrir Módulo de Carrito
          </button>
        </div>
      )}

      {/* Products Grid */}
      {loadingProducts ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white border border-slate-200 rounded-3xl h-80 animate-pulse" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center text-slate-500 text-sm">
          No hay productos publicados en el catálogo en este momento.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {products.map((product) => {
            const qty = cartQtyMap[product.id] || 0;

            return (
              <div
                key={product.id}
                className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs flex flex-col justify-between hover:border-slate-300 hover:shadow-sm transition-all group"
              >
                <div>
                  {/* Product Image (abre Ficha de Producto) */}
                  <div
                    onClick={() => setSelectedProduct(product)}
                    className="h-48 w-full overflow-hidden bg-slate-100 relative cursor-pointer"
                  >
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                    <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-xs px-2.5 py-0.5 rounded-full text-[10px] font-bold text-slate-700 border border-slate-200/80">
                      {product.category}
                    </div>

                    {catalogStats?.topSellingId === product.id && Number(catalogStats?.topSellingUnits) > 0 ? (
                      <div className="absolute top-3 right-3 bg-amber-500 text-white px-2.5 py-0.5 rounded-full text-[10px] font-bold shadow-xs flex items-center gap-1">
                        <Flame className="w-3 h-3 fill-current" />
                        <span>Más Vendido ({catalogStats.topSellingUnits} uds.)</span>
                      </div>
                    ) : catalogStats?.recommendedId === product.id ? (
                      <div className="absolute top-3 right-3 bg-emerald-600 text-white px-2.5 py-0.5 rounded-full text-[10px] font-bold shadow-xs flex items-center gap-1">
                        <Star className="w-3 h-3 fill-current" />
                        <span>Recomendado</span>
                      </div>
                    ) : null}

                    <span className="absolute bottom-2.5 right-2.5 bg-slate-900/75 text-white text-[10px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Eye className="w-3 h-3" />
                      <span>Ver Ficha</span>
                    </span>
                  </div>

                  {/* Details */}
                  <div className="p-5 space-y-2">
                    <button
                      type="button"
                      onClick={() => setSelectedProduct(product)}
                      className="font-bold text-slate-900 hover:text-orange-600 text-base leading-snug text-left transition"
                    >
                      {product.name}
                    </button>
                    <p className="text-xs text-slate-500 line-clamp-2">{product.description}</p>
                  </div>
                </div>

                {/* Price & Add to Cart */}
                <div className="p-5 pt-0 flex items-center justify-between border-t border-slate-100 mt-2">
                  <div className="pt-3">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Precio</span>
                    <span className="text-xl font-bold text-slate-900 tabular-nums">
                      ${Number(product.price).toFixed(2)}
                    </span>
                  </div>

                  <div className="pt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedProduct(product)}
                      className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-orange-600 transition"
                      title="Ver información completa del producto"
                    >
                      <Eye className="w-4 h-4" />
                    </button>

                    {qty === 0 ? (
                      <button
                        type="button"
                        onClick={() => addToCart(product.id, 1)}
                        className="flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-orange-600 text-white rounded-xl text-xs font-bold transition shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Agregar</span>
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
                          onClick={() => setCartItemQuantity(product.id, qty + 1)}
                          className="w-7 h-7 flex items-center justify-center rounded-lg bg-orange-600 text-white hover:bg-orange-700 transition shadow-2xs"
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

      {/* Módulo de Ficha / Información del Producto */}
      <ProductDetailModal
        product={selectedProduct}
        isOpen={!!selectedProduct}
        onClose={() => setSelectedProduct(null)}
        currentQtyInCart={selectedProduct ? (cartQtyMap[selectedProduct.id] || 0) : 0}
        onAddQuantity={addToCart}
        catalogStats={catalogStats}
      />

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
          const full = products.find((p) => p.id === item.product_id);
          if (full) {
            setCartOpen(false);
            setSelectedProduct(full);
          }
        }}
      />

      {/* Botón flotante de carrito en teléfono */}
      <button
        type="button"
        onClick={() => setCartOpen(true)}
        className="md:hidden fixed bottom-5 right-4 z-40 flex items-center gap-2 px-4 py-3 bg-orange-600 hover:bg-orange-700 text-white rounded-2xl font-bold text-xs shadow-lg border border-orange-500 transition"
      >
        <ShoppingBag className="w-4 h-4" />
        <span>Carrito ({totalItems})</span>
        {totalItems > 0 && (
          <span className="bg-white text-orange-700 px-1.5 py-0.5 rounded-full text-[10px] font-bold">
            ${totalPrice.toFixed(2)}
          </span>
        )}
      </button>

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
