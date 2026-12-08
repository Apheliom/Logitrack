import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Plus,
  Minus,
  ShoppingBag,
  Flame,
  Star,
  PackageCheck,
  Tag,
  ShieldCheck
} from 'lucide-react';

export const ProductDetailModal = ({
  product,
  isOpen,
  onClose,
  currentQtyInCart = 0,
  onAddQuantity,
  catalogStats
}) => {
  const [selectedQty, setSelectedQty] = useState(1);

  useEffect(() => {
    if (isOpen) setSelectedQty(1);
  }, [isOpen, product?.id]);

  if (!isOpen || !product) return null;

  const isTopSelling = catalogStats?.topSellingId === product.id && Number(catalogStats?.topSellingUnits) > 0;
  const isRecommended = !isTopSelling && catalogStats?.recommendedId === product.id;

  const handleConfirmAdd = () => {
    onAddQuantity(product.id, selectedQty);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-3xl max-w-2xl w-full max-h-[90dvh] overflow-y-auto shadow-2xl grid grid-cols-1 md:grid-cols-2 animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Columna Izquierda: Imagen completa sin recortes */}
        <div className="relative h-56 sm:h-72 md:h-auto min-h-[220px] md:min-h-[280px] max-h-[380px] bg-slate-50 border-b md:border-b-0 md:border-r border-slate-100 flex items-center justify-center p-4">
          <img
            src={product.image_url || product.image}
            alt={product.name}
            className="max-h-full max-w-full w-auto h-auto object-contain rounded-xl shadow-2xs"
          />
          <div className="absolute top-3 left-3 bg-white/95 backdrop-blur-xs px-3 py-1 rounded-full text-[11px] font-bold text-slate-800 border border-slate-200 flex items-center gap-1.5 shadow-xs">
            <Tag className="w-3 h-3 text-orange-600" />
            <span>{product.category}</span>
          </div>

          {isTopSelling && (
            <div className="absolute bottom-3 left-3 bg-amber-500 text-white px-3 py-1 rounded-full text-[11px] font-bold shadow-sm flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 fill-current" />
              <span>Más Vendido ({catalogStats.topSellingUnits} uds.)</span>
            </div>
          )}

          {isRecommended && (
            <div className="absolute bottom-3 left-3 bg-emerald-600 text-white px-3 py-1 rounded-full text-[11px] font-bold shadow-sm flex items-center gap-1">
              <Star className="w-3.5 h-3.5 fill-current" />
              <span>Recomendado por Clientes</span>
            </div>
          )}
        </div>

        {/* Columna Derecha: Detalles y Acción */}
        <div className="p-6 flex flex-col justify-between space-y-5 relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 p-1.5 rounded-full hover:bg-slate-100 transition"
            aria-label="Cerrar ficha del producto"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="space-y-3 pr-6">
            <div>
              <span className="text-[10px] uppercase tracking-wider font-bold text-orange-600">
                Ficha Técnica del Producto
              </span>
              <h2 className="text-xl font-bold text-slate-900 leading-snug mt-0.5">
                {product.name}
              </h2>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                ${Number(product.price).toFixed(2)}
              </span>
              <span className="text-xs font-semibold text-slate-400">USD</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 leading-relaxed">
              {product.description || product.desc}
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-emerald-800 flex items-center gap-1.5 font-semibold">
                <PackageCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Stock: {product.stock ?? 50} uds.</span>
              </div>
              <div className="p-2.5 rounded-xl bg-orange-50/70 border border-orange-200/80 text-orange-800 flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="w-4 h-4 text-orange-600 shrink-0" />
                <span>Entrega Verificada GPS</span>
              </div>
            </div>

            {currentQtyInCart > 0 && (
              <div className="text-[11px] font-semibold text-orange-700 bg-orange-50 border border-orange-200 px-3 py-1.5 rounded-xl">
                Ya tienes {currentQtyInCart} {currentQtyInCart === 1 ? 'unidad' : 'unidades'} en tu carrito.
              </div>
            )}
          </div>

          {/* Selector de Cantidad y Botón Agregar */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Cantidad a agregar:</span>
              <div className="flex items-center gap-2 bg-slate-100 border border-slate-200 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => setSelectedQty((q) => Math.max(1, q - 1))}
                  className="w-8 h-8 flex items-center justify-center rounded-lg bg-white text-slate-700 hover:text-rose-600 transition shadow-2xs"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="text-sm font-bold text-slate-900 w-7 text-center tabular-nums">
                  {selectedQty}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedQty((q) => Math.min(product.stock || 99, q + 1))}
                  className="w-8 h-8 flex items-center justify-center rounded-lg bg-orange-600 text-white hover:bg-orange-700 transition shadow-2xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleConfirmAdd}
              className="w-full py-3 px-4 bg-slate-900 hover:bg-orange-600 text-white rounded-2xl text-xs font-bold uppercase tracking-wider transition shadow-sm flex items-center justify-center gap-2"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>
                Agregar al Carrito (${(Number(product.price) * selectedQty).toFixed(2)})
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
