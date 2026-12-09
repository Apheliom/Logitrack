import React from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  ArrowRight,
  Database,
  ShieldCheck,
  LogIn
} from 'lucide-react';

export const CartDrawerModal = ({
  isOpen,
  onClose,
  cartItems = [],
  totalItems = 0,
  totalPrice = 0,
  isAuthenticated = false,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onProceedToCheckout,
  onInspectProduct
}) => {
  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] bg-slate-950/65 backdrop-blur-xs flex justify-end animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white h-[100dvh] max-h-[100dvh] shadow-2xl border-l border-slate-200 flex flex-col justify-between"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-orange-600 text-white flex items-center justify-center shadow-xs">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900 text-base">Tu Carrito de Compras</h2>
              <p className="text-[11px] text-slate-500 flex items-center gap-1">
                <Database className="w-3 h-3 text-emerald-600" />
                <span>
                  {isAuthenticated
                    ? 'Sincronizado en base de datos hasta que decidas sacarlo'
                    : 'Guardado localmente en este dispositivo'}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-full hover:bg-slate-200/70 transition"
            aria-label="Cerrar carrito"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Listado de Ítems */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {cartItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3 text-slate-400">
              <div className="w-16 h-16 rounded-3xl bg-slate-100 flex items-center justify-center text-slate-300">
                <ShoppingBag className="w-8 h-8" />
              </div>
              <p className="text-sm font-bold text-slate-700">Tu carrito está vacío</p>
              <p className="text-xs text-slate-400 max-w-xs">
                Agrega productos del catálogo; permanecerán guardados aquí aunque cierres sesión o recargues la página.
              </p>
            </div>
          ) : (
            cartItems.map((item) => (
              <div
                key={item.product_id}
                className="p-3.5 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 transition flex items-center gap-3.5 shadow-2xs"
              >
                <img
                  src={item.image_url}
                  alt={item.name}
                  onClick={() => onInspectProduct && onInspectProduct(item)}
                  className="w-16 h-16 rounded-xl object-cover bg-slate-100 border border-slate-200 shrink-0 cursor-pointer hover:opacity-90"
                  title="Ver información del producto"
                />

                <div className="flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => onInspectProduct && onInspectProduct(item)}
                    className="text-xs font-bold text-slate-900 hover:text-orange-600 text-left line-clamp-1 transition"
                  >
                    {item.name}
                  </button>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    ${Number(item.price).toFixed(2)} c/u ·{' '}
                    <span className="font-bold text-slate-800">
                      ${(Number(item.price) * item.quantity).toFixed(2)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between mt-2">
                    <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-xl p-0.5">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.product_id, item.quantity - 1)}
                        className="w-6 h-6 flex items-center justify-center rounded-lg bg-white text-slate-700 hover:text-rose-600 transition shadow-2xs"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-bold text-slate-900 w-6 text-center tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.product_id, item.quantity + 1)}
                        className="w-6 h-6 flex items-center justify-center rounded-lg bg-orange-600 text-white hover:bg-orange-700 transition shadow-2xs"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.product_id)}
                      className="text-[11px] text-rose-600 hover:text-rose-700 font-semibold flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-rose-50 transition"
                      title="Quitar producto del carrito"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Quitar</span>
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Pie del Carrito */}
        {cartItems.length > 0 && (
          <div className="p-5 border-t border-slate-200 bg-slate-50/90 space-y-4">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Artículos en carrito:</span>
                <span className="font-bold text-slate-900">{totalItems} unidades</span>
              </div>
              <div className="flex justify-between items-baseline pt-1 border-t border-slate-200/80">
                <span className="font-bold text-slate-900 text-sm">Total Estimado:</span>
                <span className="text-xl font-bold text-orange-600 font-mono tabular-nums">
                  ${Number(totalPrice).toFixed(2)} USD
                </span>
              </div>
            </div>

            {isAuthenticated ? (
              <div className="flex items-center gap-2 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Entrega protegida con rastreo GPS en vivo y firma digital.</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-[11px] text-orange-800 bg-orange-50 border border-orange-200 px-3 py-2 rounded-xl">
                <LogIn className="w-4 h-4 text-orange-600 shrink-0" />
                <span>Inicia sesión para finalizar tu compra. Este carrito se unirá automáticamente a tu cuenta.</span>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClearCart}
                className="px-3.5 py-3 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-600 text-xs font-bold transition"
                title="Vaciar todo el carrito"
              >
                Vaciar
              </button>
              <button
                type="button"
                onClick={onProceedToCheckout}
                className="flex-1 py-3 px-4 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold uppercase tracking-wider shadow-sm transition flex items-center justify-center gap-2"
              >
                {!isAuthenticated && <LogIn className="w-4 h-4" />}
                <span>{isAuthenticated ? 'Confirmar Ubicación y Pagar' : 'Iniciar Sesión para Comprar'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
