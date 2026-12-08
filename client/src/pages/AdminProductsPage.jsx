import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../api/client';
import {
  ShoppingBag,
  Plus,
  Edit3,
  Trash2,
  Upload,
  Link2,
  CheckCircle2,
  AlertCircle,
  RotateCw,
  X,
  Eye,
  EyeOff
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
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);

  const [formData, setFormData] = useState({
    name: '',
    category: 'Tecnología',
    price: '',
    stock: '50',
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
      console.error('[AdminProductsPage Error]', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const openCreateModal = () => {
    setEditingProduct(null);
    setFormData({
      name: '',
      category: 'Tecnología',
      price: '',
      stock: '50',
      description: '',
      image_url: ''
    });
    setMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setFormData({
      name: product.name || '',
      category: product.category || 'General',
      price: product.price !== undefined ? String(product.price) : '',
      stock: product.stock !== undefined ? String(product.stock) : '50',
      description: product.description || '',
      image_url: product.image_url || ''
    });
    setMsg(null);
    setModalOpen(true);
  };

  // Compresión automática de imagen cargada desde disco o cámara vía Canvas (JPEG 0.82)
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

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (!formData.image_url.trim()) {
      setMsg({ type: 'error', text: 'Debes subir una imagen desde tu equipo o ingresar una URL válida.' });
      return;
    }

    setSaving(true);
    setMsg(null);

    try {
      const payload = {
        name: formData.name,
        category: formData.category,
        price: parseFloat(formData.price),
        stock: parseInt(formData.stock, 10) || 0,
        description: formData.description,
        image_url: formData.image_url
      };

      const res = editingProduct
        ? await api.put(`/products/${editingProduct.id}`, payload)
        : await api.post('/products', payload);

      if (res.success) {
        setMsg({ type: 'success', text: res.message });
        await loadProducts();
        setTimeout(() => {
          setModalOpen(false);
          setMsg(null);
        }, 900);
      }
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Error al guardar el producto.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (product) => {
    try {
      const res = await api.put(`/products/${product.id}`, {
        is_active: !product.is_active
      });
      if (res.success) {
        loadProducts();
      }
    } catch (err) {
      alert('Error al cambiar estado del producto: ' + err.message);
    }
  };

  const handleDelete = async (product) => {
    if (!window.confirm(`¿Eliminar "${product.name}" del catálogo? Si tiene pedidos históricos se ocultará para preservar las facturas.`)) {
      return;
    }
    try {
      const res = await api.delete(`/products/${product.id}`);
      if (res.success) {
        loadProducts();
      }
    } catch (err) {
      alert('Error al eliminar producto: ' + err.message);
    }
  };

  const activeCount = products.filter((p) => p.is_active).length;
  const totalSoldUnits = products.reduce((acc, p) => acc + (p.total_sold || 0), 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Cabecera */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold text-orange-600 uppercase tracking-wider">
            Gestión Dinámica de Tienda Express
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Administración del Catálogo de Productos
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Agrega, edita o sube fotografías de nuevos artículos en tiempo real sin tocar código.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={loadProducts}
            className="flex items-center gap-2 px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-2xl text-xs font-bold transition shadow-xs"
          >
            <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
          <button
            onClick={openCreateModal}
            className="flex items-center gap-2 px-4 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-2xl text-xs font-bold transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Agregar Producto</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          title="Total Productos"
          value={products.length}
          subtitle="Registrados en BD"
          icon={ShoppingBag}
          variant="default"
        />
        <MetricCard
          title="Publicados en Tienda"
          value={activeCount}
          subtitle="Visibles para clientes"
          icon={CheckCircle2}
          variant="emerald"
        />
        <MetricCard
          title="Unidades Vendidas"
          value={totalSoldUnits}
          subtitle="Histórico acumulado"
          icon={ShoppingBag}
          variant="sky"
        />
      </div>

      {/* Grid de Productos Administrables */}
      <div className="bg-white border border-slate-200 rounded-3xl shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/90 bg-slate-50/70 flex items-center justify-between">
          <span className="text-sm font-bold text-slate-900">Catálogo Maestro ({products.length})</span>
          <span className="text-xs text-slate-500">Cambios reflejados al instante en la tienda</span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-400 text-sm">Cargando productos desde PostgreSQL...</div>
        ) : products.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-sm">No hay productos registrados todavía.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {products.map((prod) => (
              <div
                key={prod.id}
                className={`p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/60 transition ${
                  !prod.is_active ? 'opacity-65 bg-slate-50/50' : ''
                }`}
              >
                <div className="flex items-start gap-4 flex-1 min-w-0">
                  <img
                    src={prod.image_url}
                    alt={prod.name}
                    className="w-20 h-20 rounded-2xl object-cover bg-slate-100 border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                        {prod.category}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          prod.is_active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-200 text-slate-600 border-slate-300'
                        }`}
                      >
                        {prod.is_active ? 'Activo en Tienda' : 'Oculto'}
                      </span>
                      <span className="text-[11px] font-mono font-bold text-orange-600">
                        ${Number(prod.price).toFixed(2)} USD
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 truncate">{prod.name}</h3>
                    <p className="text-xs text-slate-500 line-clamp-2">{prod.description}</p>
                    <div className="text-[11px] text-slate-400 flex items-center gap-3 pt-0.5">
                      <span>Stock: <strong className="text-slate-700">{prod.stock}</strong></span>
                      <span>Vendidos: <strong className="text-slate-700">{prod.total_sold || 0}</strong></span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleToggleActive(prod)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition"
                    title={prod.is_active ? 'Ocultar de la tienda' : 'Publicar en la tienda'}
                  >
                    {prod.is_active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{prod.is_active ? 'Ocultar' : 'Mostrar'}</span>
                  </button>
                  <button
                    onClick={() => openEditModal(prod)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-orange-600 text-white text-xs font-bold transition shadow-xs"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>
                  <button
                    onClick={() => handleDelete(prod)}
                    className="p-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 transition"
                    title="Eliminar producto"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Crear / Editar Producto */}
      {modalOpen && createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl relative max-h-[92vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-700 p-1.5 rounded-full hover:bg-slate-100 transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="mb-5">
              <span className="text-[11px] font-bold text-orange-600 uppercase tracking-wider">
                {editingProduct ? 'Modificar Artículo' : 'Nuevo Artículo para la Tienda'}
              </span>
              <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                {editingProduct ? editingProduct.name : 'Agregar Producto al Catálogo'}
              </h3>
            </div>

            {msg && (
              <div
                className={`p-3 rounded-2xl text-xs font-semibold flex items-center gap-2 mb-4 ${
                  msg.type === 'success'
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                    : 'bg-rose-50 border border-rose-200 text-rose-700'
                }`}
              >
                {msg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                <span>{msg.text}</span>
              </div>
            )}

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nombre del Producto *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Mouse Gamer Inalámbrico RGB"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="col-span-1">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Precio (USD) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    placeholder="25.00"
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Stock *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formData.stock}
                    onChange={(e) => setFormData({ ...formData, stock: e.target.value })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Categoría *</label>
                  <input
                    type="text"
                    required
                    list="category-suggestions"
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-orange-500"
                  />
                  <datalist id="category-suggestions">
                    {CATEGORY_SUGGESTIONS.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Descripción Completa *</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Describe características técnicas, materiales y detalles clave del producto..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                />
              </div>

              {/* Imagen por archivo local o URL */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800">Imagen del Producto *</label>
                  <label className="cursor-pointer flex items-center gap-1.5 px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-[11px] font-bold transition shadow-xs">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Subir Imagen</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="relative">
                  <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="O pega una URL externa (https://...)"
                    value={formData.image_url?.startsWith('data:') ? '(Imagen local cargada y comprimida)' : formData.image_url}
                    onChange={(e) => {
                      if (!e.target.value.startsWith('(Imagen local')) {
                        setFormData({ ...formData, image_url: e.target.value });
                      }
                    }}
                    className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-700 focus:outline-none focus:border-orange-500"
                  />
                </div>

                {formData.image_url && (
                  <div className="h-36 w-full rounded-xl overflow-hidden border border-slate-200 bg-white">
                    <img
                      src={formData.image_url}
                      alt="Vista previa"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold transition shadow-sm disabled:opacity-50"
                >
                  {saving ? 'Guardando...' : editingProduct ? 'Guardar Cambios' : 'Publicar Producto'}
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
