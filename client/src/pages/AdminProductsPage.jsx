import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useSocket } from '../context/SocketContext';
import {
  Boxes,
  Plus,
  Edit3,
  Trash2,
  Upload,
  Link2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  RotateCw,
  X,
  Eye,
  EyeOff,
  Search,
  ArrowUpDown,
  TrendingUp,
  History,
  PackageCheck,
  DollarSign
} from 'lucide-react';
import { MetricCard } from '../components/UI/MetricCard';

const CATEGORY_SUGGESTIONS = [
  'Tecnología',
  'Audio',
  'Salud & Cuidado',
  'Gourmet',
  'Ferretería',
  'Accesorios',
  'Hogar',
  'Oficina'
];

export const AdminProductsPage = () => {
  const { socket } = useSocket();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);

  // Filtros de Inventario
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [stockFilter, setStockFilter] = useState('ALL'); // 'ALL' | 'HEALTHY' | 'LOW' | 'OUT' | 'INACTIVE'

  // Modal de Ajuste Rápido de Stock
  const [adjustModal, setAdjustModal] = useState(null); // product | null
  const [adjustType, setAdjustType] = useState('IN_RESTOCK'); // 'IN_RESTOCK' | 'ADJUST_OUT'
  const [adjustQty, setAdjustQty] = useState('10');
  const [adjustNotes, setAdjustNotes] = useState('');
  const [adjustSaving, setAdjustSaving] = useState(false);
  const [adjustErr, setAdjustErr] = useState(null);

  const [formData, setFormData] = useState({
    sku: '',
    name: '',
    category: 'Tecnología',
    price: '',
    cost_price: '',
    stock: '50',
    min_stock: '5',
    description: '',
    image_url: ''
  });

  const loadProducts = async () => {
    try {
      setLoading(true);
      const res = await api.get('/products/admin/all');
      if (res.success) {
        setProducts(res.products || []);
      }
    } catch (err) {
      console.error('[AdminInventory Error]', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  useEffect(() => {
    if (!socket) return;
    const handleCatalogUpdate = () => loadProducts();
    socket.on('catalog:updated', handleCatalogUpdate);
    return () => socket.off('catalog:updated', handleCatalogUpdate);
  }, [socket]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setFormData({
      sku: '',
      name: '',
      category: 'Tecnología',
      price: '',
      cost_price: '',
      stock: '50',
      min_stock: '5',
      description: '',
      image_url: ''
    });
    setMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setFormData({
      sku: product.sku || '',
      name: product.name || '',
      category: product.category || 'General',
      price: product.price !== undefined ? String(product.price) : '',
      cost_price: product.cost_price !== undefined ? String(product.cost_price) : '0',
      stock: product.stock !== undefined ? String(product.stock) : '50',
      min_stock: product.min_stock !== undefined ? String(product.min_stock) : '5',
      description: product.description || '',
      image_url: product.image_url || ''
    });
    setMsg(null);
    setModalOpen(true);
  };

  const openAdjustModal = (product) => {
    setAdjustModal(product);
    setAdjustType('IN_RESTOCK');
    setAdjustQty('10');
    setAdjustNotes('');
    setAdjustErr(null);
  };

  const handleImageFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const MAX_WIDTH = 900;
        let width = img.width;
        let height = img.height;
        if (width > MAX_WIDTH) {
          height = Math.round((height * MAX_WIDTH) / width);
          width = MAX_WIDTH;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.82);
        setFormData((prev) => ({ ...prev, image_url: compressedDataUrl }));
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.image_url) {
      setMsg({ type: 'error', text: 'Debes cargar una imagen o proporcionar un enlace URL válido.' });
      return;
    }
    setSaving(true);
    setMsg(null);

    try {
      const payload = {
        sku: formData.sku,
        name: formData.name,
        category: formData.category,
        price: Number(formData.price),
        cost_price: Number(formData.cost_price || 0),
        stock: parseInt(formData.stock, 10) || 0,
        min_stock: parseInt(formData.min_stock, 10) || 5,
        description: formData.description,
        image_url: formData.image_url
      };

      const res = editingProduct
        ? await api.put(`/products/${editingProduct.id}`, payload)
        : await api.post('/products', payload);

      if (res.success) {
        setModalOpen(false);
        await loadProducts();
      } else {
        setMsg({ type: 'error', text: res.message || 'No se pudo guardar el registro.' });
      }
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Error al guardar producto.' });
    } finally {
      setSaving(false);
    }
  };

  const handleAdjustStockSubmit = async (e) => {
    e.preventDefault();
    if (!adjustModal) return;
    const qty = Math.abs(parseInt(adjustQty, 10) || 0);
    if (qty <= 0) {
      setAdjustErr('Ingresa una cantidad mayor a 0.');
      return;
    }
    const delta = adjustType === 'IN_RESTOCK' ? qty : -qty;
    setAdjustSaving(true);
    setAdjustErr(null);
    try {
      const res = await api.post(`/products/${adjustModal.id}/adjust-stock`, {
        delta,
        movement_type: adjustType,
        notes: adjustNotes
      });
      if (res.success) {
        setAdjustModal(null);
        await loadProducts();
      }
    } catch (err) {
      setAdjustErr(err.message || 'Error al ajustar inventario.');
    } finally {
      setAdjustSaving(false);
    }
  };

  const handleToggleActive = async (product) => {
    try {
      await api.put(`/products/${product.id}`, { is_active: !product.is_active });
      await loadProducts();
    } catch (err) {
      alert(err.message || 'No se pudo cambiar el estado del ítem.');
    }
  };

  const handleDelete = async (product) => {
    if (!window.confirm(`¿Deseas eliminar o archivar "${product.name}" del inventario?`)) return;
    try {
      const res = await api.delete(`/products/${product.id}`);
      if (res.success) {
        await loadProducts();
      }
    } catch (err) {
      alert(err.message || 'Error al eliminar ítem.');
    }
  };

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean));
    return ['ALL', ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const q = searchTerm.trim().toLowerCase();
      if (q) {
        const hay = `${p.name} ${p.sku || ''} ${p.category} ${p.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;

      const minStock = p.min_stock ?? 5;
      if (stockFilter === 'INACTIVE') return !p.is_active;
      if (stockFilter === 'OUT') return p.stock === 0;
      if (stockFilter === 'LOW') return p.stock > 0 && p.stock <= minStock;
      if (stockFilter === 'HEALTHY') return p.is_active && p.stock > minStock;
      return true;
    });
  }, [products, searchTerm, categoryFilter, stockFilter]);

  const totalUnits = products.reduce((acc, p) => acc + (p.stock || 0), 0);
  const totalSold = products.reduce((acc, p) => acc + (p.total_sold || 0), 0);
  const inventoryValue = products.reduce((acc, p) => acc + (Number(p.price || 0) * (p.stock || 0)), 0);
  const lowOrOutCount = products.filter((p) => p.is_active && p.stock <= (p.min_stock ?? 5)).length;

  const getStockBadge = (p) => {
    const min = p.min_stock ?? 5;
    if (!p.is_active) {
      return { label: 'Inactivo', cls: 'bg-slate-100 text-slate-500 border-slate-200' };
    }
    if (p.stock === 0) {
      return { label: 'Agotado', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
    }
    if (p.stock <= min) {
      return { label: 'Stock Bajo', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
    }
    return { label: 'Óptimo', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Cabecera Sofisticada */}
      <div className="bg-slate-950 text-white rounded-3xl p-6 sm:p-8 shadow-elevated border border-slate-800 relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-25 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(circle at 85% 20%, rgba(249,115,22,0.55), transparent 50%)'
          }}
        />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/20 border border-orange-400/30 text-orange-200 text-xs font-bold">
              <Boxes className="w-3.5 h-3.5" />
              <span>Control Central de Almacén · Descuento Automático en Tiempo Real</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Inventario Maestro LogiTrack
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Gestiona SKUs, umbrales de reposición, costos y existencias sincronizadas automáticamente con cada compra en Tienda Express.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/admin/audit"
              className="px-4 py-2.5 bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl text-xs font-semibold text-white transition flex items-center gap-2"
            >
              <History className="w-4 h-4 text-orange-400" />
              <span>Bitácora de Movimientos</span>
            </Link>
            <button
              onClick={loadProducts}
              className="p-2.5 bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl text-slate-200 transition"
              title="Actualizar inventario"
            >
              <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={openCreateModal}
              className="flex items-center gap-2 px-5 py-2.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold uppercase tracking-wider shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo Ítem / SKU</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPIs Ejecutivos de Inventario */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          title="SKUs Registrados"
          value={products.length}
          subtitle={`${products.filter((p) => p.is_active).length} activos en tienda`}
          icon={Boxes}
          color="orange"
        />
        <MetricCard
          title="Existencias Totales"
          value={totalUnits}
          subtitle={`${totalSold} unidades despachadas`}
          icon={PackageCheck}
          color="emerald"
        />
        <MetricCard
          title="Valorización Venta"
          value={`$${inventoryValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          subtitle="Capital en mercancía"
          icon={DollarSign}
          color="slate"
        />
        <MetricCard
          title="Alertas de Stock"
          value={lowOrOutCount}
          subtitle={lowOrOutCount > 0 ? 'Requieren reposición' : 'Niveles saludables'}
          icon={AlertTriangle}
          color={lowOrOutCount > 0 ? 'rose' : 'emerald'}
        />
      </div>

      {/* Barra de Búsqueda y Filtros */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por nombre, SKU, categoría o ID..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 text-xs sm:text-sm outline-none transition"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 outline-none focus:border-orange-500"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'ALL' ? 'Todas las categorías' : cat}
              </option>
            ))}
          </select>

          <select
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 outline-none focus:border-orange-500"
          >
            <option value="ALL">Todos los estados</option>
            <option value="HEALTHY">Stock Óptimo</option>
            <option value="LOW">Stock Bajo</option>
            <option value="OUT">Agotados (0)</option>
            <option value="INACTIVE">Ocultos / Inactivos</option>
          </select>
        </div>
      </div>

      {/* Tabla Profesional (Desktop) + Tarjetas (Móvil) */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white border border-slate-200 rounded-3xl h-64 animate-pulse" />
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center space-y-2 text-slate-500">
          <Boxes className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No hay registros que coincidan con los filtros</p>
          <p className="text-xs">Prueba limpiando la búsqueda o crea un nuevo SKU.</p>
        </div>
      ) : (
        <>
          {/* Vista Tabla Desktop */}
          <div className="hidden lg:block bg-white border border-slate-200 rounded-3xl shadow-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-3.5">Producto / SKU</th>
                    <th className="px-4 py-3.5">Categoría</th>
                    <th className="px-4 py-3.5">Precio / Costo</th>
                    <th className="px-4 py-3.5">Stock Actual</th>
                    <th className="px-4 py-3.5">Estado</th>
                    <th className="px-4 py-3.5 text-center">Vendidos</th>
                    <th className="px-5 py-3.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredProducts.map((p) => {
                    const st = getStockBadge(p);
                    const min = p.min_stock ?? 5;
                    const pct = Math.min(100, Math.round((p.stock / Math.max(min * 3, 15)) * 100));
                    return (
                      <tr key={p.id} className={`hover:bg-orange-50/30 transition ${!p.is_active ? 'opacity-65' : ''}`}>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <img
                              src={p.image_url}
                              alt={p.name}
                              className="w-12 h-12 rounded-xl object-cover border border-slate-200 bg-slate-100 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate max-w-[230px]">{p.name}</div>
                              <div className="text-[11px] font-mono text-slate-400">
                                {p.sku ? `SKU: ${p.sku}` : `ID: ${p.id.slice(0, 10)}`}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold text-[11px]">
                            {p.category}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-mono">
                          <div className="font-bold text-slate-900">${Number(p.price).toFixed(2)}</div>
                          <div className="text-[10px] text-slate-400">Costo: ${Number(p.cost_price || 0).toFixed(2)}</div>
                        </td>
                        <td className="px-4 py-3.5 min-w-[150px]">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-bold text-slate-900 tabular-nums">{p.stock} uds</span>
                            <span className="text-[10px] text-slate-400">Mín: {min}</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                p.stock === 0 ? 'bg-rose-500' : p.stock <= min ? 'bg-amber-500' : 'bg-emerald-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold border ${st.cls}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-center font-bold text-slate-700 tabular-nums">
                          {p.total_sold || 0}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openAdjustModal(p)}
                              className="px-2.5 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 border border-orange-200 text-orange-700 font-bold text-[11px] transition flex items-center gap-1"
                              title="Ajustar / Reponer Stock"
                            >
                              <ArrowUpDown className="w-3.5 h-3.5" />
                              <span>Stock</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                              title="Editar ficha"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(p)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition"
                              title={p.is_active ? 'Ocultar de tienda' : 'Activar en tienda'}
                            >
                              {p.is_active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5 text-emerald-600" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(p)}
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
                              title="Eliminar"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Vista Tarjetas Móvil / Tablet */}
          <div className="lg:hidden grid grid-cols-1 sm:grid-cols-2 gap-4">
            {filteredProducts.map((p) => {
              const st = getStockBadge(p);
              return (
                <div
                  key={p.id}
                  className={`bg-white border border-slate-200 rounded-3xl p-4 shadow-card space-y-3 ${!p.is_active ? 'opacity-70' : ''}`}
                >
                  <div className="flex items-start gap-3">
                    <img
                      src={p.image_url}
                      alt={p.name}
                      className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase text-orange-600">{p.category}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.cls}`}>{st.label}</span>
                      </div>
                      <h3 className="font-bold text-sm text-slate-900 line-clamp-1 mt-0.5">{p.name}</h3>
                      <div className="flex items-center justify-between text-xs mt-1">
                        <span className="font-bold font-mono text-slate-900">${Number(p.price).toFixed(2)}</span>
                        <span className="text-slate-600 font-semibold">Stock: {p.stock} uds</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => openAdjustModal(p)}
                      className="col-span-2 py-2 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5" />
                      <span>Ajustar Stock</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(p)}
                      className="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      className="py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Modal Ajuste Rápido de Stock */}
      {adjustModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setAdjustModal(null)}
          >
            <div
              className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Ajuste de Inventario</h3>
                  <p className="text-xs text-slate-500">
                    {adjustModal.name} · Stock actual: <strong>{adjustModal.stock} uds</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAdjustModal(null)}
                  className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {adjustErr && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{adjustErr}</span>
                </div>
              )}

              <form onSubmit={handleAdjustStockSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdjustType('IN_RESTOCK')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition ${
                      adjustType === 'IN_RESTOCK'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    + Reposición (Entrada)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustType('ADJUST_OUT')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition ${
                      adjustType === 'ADJUST_OUT'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    - Merma / Salida
                  </button>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Cantidad de Unidades</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={adjustQty}
                    onChange={(e) => setAdjustQty(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono font-bold outline-none focus:border-orange-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Motivo / Nota para Bitácora</label>
                  <input
                    type="text"
                    required
                    value={adjustNotes}
                    onChange={(e) => setAdjustNotes(e.target.value)}
                    placeholder="Ej: Ingreso factura proveedor #402 / Ajuste físico"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-orange-500"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setAdjustModal(null)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={adjustSaving}
                    className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold uppercase tracking-wider shadow-sm"
                  >
                    {adjustSaving ? 'Aplicando...' : 'Aplicar y Registrar'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Modal Crear / Editar Ítem */}
      {modalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setModalOpen(false)}
          >
            <div
              className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {editingProduct ? 'Editar Ficha de Inventario' : 'Nuevo Ítem en Inventario'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Todos los cambios quedan auditados automáticamente en la bitácora del sistema.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="text-slate-400 hover:text-slate-700 p-1.5 rounded-full hover:bg-slate-200/70"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSave} className="p-6 overflow-y-auto space-y-4">
                {msg && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{msg.text}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-bold text-slate-700">Nombre del Producto</label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-orange-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Código SKU</label>
                    <input
                      type="text"
                      value={formData.sku}
                      onChange={(e) => setFormData((p) => ({ ...p, sku: e.target.value.toUpperCase() }))}
                      placeholder="SKU-001"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono uppercase outline-none focus:border-orange-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="col-span-2 sm:col-span-1 space-y-1">
                    <label className="text-xs font-bold text-slate-700">Categoría</label>
                    <select
                      value={formData.category}
                      onChange={(e) => setFormData((p) => ({ ...p, category: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold outline-none focus:border-orange-500"
                    >
                      {CATEGORY_SUGGESTIONS.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Precio Venta ($)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={formData.price}
                      onChange={(e) => setFormData((p) => ({ ...p, price: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono outline-none focus:border-orange-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Costo ($)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.cost_price}
                      onChange={(e) => setFormData((p) => ({ ...p, cost_price: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono outline-none focus:border-orange-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Stock / Mín.</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        min="0"
                        required
                        value={formData.stock}
                        onChange={(e) => setFormData((p) => ({ ...p, stock: e.target.value }))}
                        title="Stock actual"
                        className="w-full px-2.5 py-2.5 rounded-xl border border-slate-200 text-xs font-mono outline-none focus:border-orange-500"
                      />
                      <input
                        type="number"
                        min="0"
                        required
                        value={formData.min_stock}
                        onChange={(e) => setFormData((p) => ({ ...p, min_stock: e.target.value }))}
                        title="Stock mínimo de alerta"
                        className="w-full px-2.5 py-2.5 rounded-xl border border-slate-200 text-xs font-mono outline-none focus:border-orange-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Descripción</label>
                  <textarea
                    rows={2}
                    required
                    value={formData.description}
                    onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-orange-500 resize-none"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700">Fotografía del Producto</label>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <label className="cursor-pointer px-4 py-2.5 rounded-xl border border-dashed border-orange-300 bg-orange-50/70 hover:bg-orange-100/70 text-orange-700 text-xs font-bold flex items-center justify-center gap-2 shrink-0">
                      <Upload className="w-4 h-4" />
                      <span>Subir Archivo</span>
                      <input type="file" accept="image/*" onChange={handleImageFileUpload} className="hidden" />
                    </label>
                    <div className="relative flex-1">
                      <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={formData.image_url}
                        onChange={(e) => setFormData((p) => ({ ...p, image_url: e.target.value }))}
                        placeholder="o pega una URL de imagen..."
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs outline-none focus:border-orange-500"
                      />
                    </div>
                  </div>
                  {formData.image_url && (
                    <img
                      src={formData.image_url}
                      alt="Vista previa"
                      className="w-24 h-24 rounded-2xl object-cover border border-slate-200 mt-2"
                    />
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold uppercase tracking-wider shadow-sm"
                  >
                    {saving ? 'Guardando...' : editingProduct ? 'Guardar Cambios' : 'Registrar en Inventario'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
