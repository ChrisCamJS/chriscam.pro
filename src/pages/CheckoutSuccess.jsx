// src/pages/CheckoutSuccess.jsx
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle, Loader2, ArrowRight, Palette } from 'lucide-react';
import { apiClient, formatCurrency } from '../services/api';
import { useCart } from '../context/CartContext';

export default function CheckoutSuccess() {
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get('session_id');
  const { clearCart } = useCart();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(Boolean(sessionId));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    apiClient
      .get(`/checkout/verify?session_id=${encodeURIComponent(sessionId)}`)
      .then((res) => {
        if (!active) return;
        setOrder(res.order);
        clearCart();
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Could not verify payment status yet.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId, clearCart]);

  return (
    <section className="py-12 sm:py-20 px-4 sm:px-6 grow bg-body flex items-center justify-center">
      <div className="w-full max-w-xl md:max-w-2xl bg-surface rounded-2xl shadow-lg border border-border p-6 sm:p-10 text-center">
        {loading ? (
          <div className="py-12">
            <Loader2 className="w-10 h-10 animate-spin text-primary mx-auto mb-3" />
            <p className="text-text-muted">Confirming your payment with Stripe...</p>
          </div>
        ) : (
          <>
            <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
            <h1 className="text-3xl font-bold text-text-main mb-2">Order Confirmed!</h1>
            <p className="text-text-muted mb-4">
              Thank you for your order. Your branding profile snapshot is attached so I can start building your demo right away.
            </p>
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6 text-sm text-blue-900">
              <p className="font-semibold">What happens next?</p>
              <p className="mt-1">
                Someone will be in contact with you within <strong>24–48 hours</strong> with an update on your project and next steps.
              </p>
            </div>

            {error && (
              <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3 mb-6">
                {error}
              </p>
            )}

            {order && (
              <div className="text-left bg-body rounded-xl border border-border p-4 mb-6 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-text-muted">Order #</span>
                  <span className="font-semibold text-text-main">{order.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Status</span>
                  <span className="font-semibold uppercase text-green-600">{order.status}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-2">
                  <span className="text-text-muted">Total</span>
                  <span className="font-bold text-text-main">{formatCurrency(order.total_cents)}</span>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                to="/account"
                className="px-5 py-3 rounded-xl bg-primary text-white font-bold flex items-center justify-center gap-2 hover:bg-primary-hover transition-colors"
              >
                <Palette className="w-4 h-4" />
                Review Branding & Preview
              </Link>
              <Link
                to="/"
                className="px-5 py-3 rounded-xl border border-border text-text-main font-semibold flex items-center justify-center gap-2 hover:bg-slate-50 transition-colors"
              >
                Back Home
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
