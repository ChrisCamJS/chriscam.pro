// src/pages/CheckoutCancel.jsx
import { Link } from 'react-router-dom';
import { XCircle, ArrowLeft } from 'lucide-react';
import { useCart } from '../context/CartContext';

export default function CheckoutCancel() {
  const { setIsOpen } = useCart();

  return (
    <section className="py-12 sm:py-20 px-4 sm:px-6 grow bg-body flex items-center justify-center">
      <div className="w-full max-w-xl md:max-w-2xl bg-surface rounded-2xl shadow-lg border border-border p-6 sm:p-10 text-center">
        <XCircle className="w-16 h-16 text-amber-500 mx-auto mb-4" />
        <h1 className="text-3xl font-bold text-text-main mb-2">Checkout Cancelled</h1>
        <p className="text-text-muted mb-6">
          No payment was processed. Your selected services are still saved in your cart whenever you're ready.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="px-5 py-3 rounded-xl bg-primary text-white font-bold hover:bg-primary-hover transition-colors"
          >
            Reopen Cart
          </button>
          <Link
            to="/"
            className="px-5 py-3 rounded-xl border border-border text-text-main font-semibold flex items-center justify-center gap-2 hover:bg-slate-50 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Return Home
          </Link>
        </div>
      </div>
    </section>
  );
}
