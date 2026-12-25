// src/components/CartDrawer/CartDrawer.jsx
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { X, Trash2, Plus, Minus, ShoppingBag, CreditCard, Palette, Loader2 } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useSiteData } from '../../context/SiteDataContext';
import { useToast } from '../../context/ToastContext';
import { apiClient, formatCurrency } from '../../services/api';
import { ServiceIcon } from '../../utils/icons';

export default function CartDrawer() {
  const { items, isOpen, setIsOpen, addItem, updateQuantity, removeItem, subtotalCents, hasRecurring } = useCart();
  const { isAuthenticated } = useAuth();
  const { services } = useSiteData();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [checkingOut, setCheckingOut] = useState(false);

  const maintenanceUpsell = !hasRecurring
    ? services.find(
        (s) => s.billing_type === 'monthly' && s.is_active !== false && !items.some((it) => it.id === s.id)
      )
    : null;

  if (!isOpen) return null;

  const handleCheckout = async () => {
    if (!isAuthenticated) {
      setIsOpen(false);
      addToast('Please sign in or create an account to checkout.', 'info');
      navigate('/login', { state: { from: '/account' } });
      return;
    }

    setCheckingOut(true);
    try {
      const payload = {
        items: items.map((it) => ({
          service_id: it.id,
          quantity: it.quantity,
        })),
      };
      const res = await apiClient.post('/checkout/create-session', payload);
      if (res?.url) {
        window.location.href = res.url;
        return;
      }
      addToast('Unable to start Stripe checkout session.', 'error');
    } catch (err) {
      addToast(err.message || 'Checkout failed. Check Stripe settings in backend/.env.', 'error');
    } finally {
      setCheckingOut(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end items-start sm:items-center p-3 sm:p-6">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close cart"
        onClick={() => setIsOpen(false)}
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs cursor-pointer"
      />

      {/* Floating Slide-Over Panel */}
      <aside className="relative w-full max-w-md max-h-[90vh] sm:max-h-[85vh] bg-surface rounded-2xl border border-border shadow-2xl flex flex-col overflow-hidden z-10">
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-border bg-surface">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-bold text-text-main">Your Cart</h2>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="p-2 rounded-lg text-text-muted hover:text-text-main hover:bg-slate-100 transition-colors"
            aria-label="Close cart drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {items.length === 0 ? (
            <div className="text-center py-16">
              <ShoppingBag className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <p className="text-text-main font-semibold mb-1">Your cart is empty</p>
              <p className="text-sm text-text-muted mb-6">
                Pick a service package to get started on your new website or app.
              </p>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  navigate('/#services');
                }}
                className="px-5 py-2.5 rounded-lg bg-primary text-white font-semibold hover:bg-primary-hover transition-colors"
              >
                Browse Services
              </button>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="flex gap-4 p-4 rounded-xl border border-border bg-body"
              >
                <div className="w-11 h-11 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
                  <ServiceIcon name={item.icon} className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-text-main text-sm leading-snug">
                      {item.title}
                    </h3>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="text-slate-400 hover:text-red-500 transition-colors"
                      aria-label={`Remove ${item.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-text-muted mt-0.5">
                    {formatCurrency(item.price_cents)}
                    {item.billing_type === 'monthly' ? '/mo' : ''}
                  </p>
                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center rounded-lg border border-border bg-white">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, item.quantity - 1)}
                        className="p-1.5 text-text-muted hover:text-text-main"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 text-sm font-semibold text-text-main">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, item.quantity + 1)}
                        className="p-1.5 text-text-muted hover:text-text-main"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="font-bold text-text-main text-sm">
                      {formatCurrency(item.price_cents * item.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-border px-6 py-5 space-y-4 bg-surface">
            {maintenanceUpsell && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-text-main truncate">
                    Add {maintenanceUpsell.title}?
                  </p>
                  <p className="text-[11px] text-text-muted">
                    {formatCurrency(maintenanceUpsell.price_cents)}/mo — updates, backups & support.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    addItem(maintenanceUpsell);
                    addToast(`Added "${maintenanceUpsell.title}" to your cart.`, 'success');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary-hover shrink-0"
                >
                  + Add
                </button>
              </div>
            )}

            <Link
              to="/account"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2 text-sm text-primary font-medium hover:underline"
            >
              <Palette className="w-4 h-4" />
              Fill out your Branding Profile & Preview before checkout
            </Link>

            <div className="flex items-center justify-between text-base">
              <span className="text-text-muted font-medium">Subtotal</span>
              <span className="text-xl font-bold text-text-main">
                {formatCurrency(subtotalCents)}
                {hasRecurring ? <span className="text-xs font-normal text-text-muted"> (incl. recurring)</span> : null}
              </span>
            </div>

            <button
              type="button"
              onClick={handleCheckout}
              disabled={checkingOut}
              className="w-full py-3.5 px-5 rounded-xl bg-primary text-white font-bold flex items-center justify-center gap-2 hover:bg-primary-hover transition-colors shadow-sm disabled:opacity-60"
            >
              {checkingOut ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Connecting to Stripe...
                </>
              ) : (
                <>
                  <CreditCard className="w-5 h-5" />
                  {isAuthenticated ? 'Checkout with Stripe' : 'Sign In to Checkout'}
                </>
              )}
            </button>
            <p className="text-xs text-center text-text-muted">
              Secure payments powered by Stripe.
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}
