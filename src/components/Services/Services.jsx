// src/components/Services/Services.jsx
import { ShoppingCart, MessageSquare } from 'lucide-react';
import { useSiteData } from '../../context/SiteDataContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { ServiceIcon } from '../../utils/icons';

export default function Services() {
  const { services } = useSiteData();
  const { addItem } = useCart();
  const { addToast } = useToast();

  const handleAddToCart = (service) => {
    addItem(service);
    addToast(`Added "${service.title}" to your cart.`, 'success');
  };

  const scrollToContact = () => {
    const el = document.querySelector('#contact');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section id="services" className="py-20 bg-body">
      <div className="max-w-6xl mx-auto px-6">
        <div className="text-center mb-16">
          <h2 className="text-4xl font-bold text-text-main mb-4">Services & Pricing</h2>
          <p className="text-lg text-text-muted max-w-2xl mx-auto">
            From targeted audits to massive full-stack applications. Transparent pricing, pristine code,
            and scalable solutions engineered by a Meta & Google Certified Developer.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {services.map((service) => {
            const isCustom = service.billing_type === 'custom' || !service.price_cents;
            if (isCustom) {
              return (
                <div
                  key={service.id}
                  className="md:col-span-2 lg:col-span-3 bg-linear-to-r from-slate-900 via-slate-800 to-blue-950 text-white p-8 sm:p-10 rounded-2xl shadow-lg border border-slate-700 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-5 max-w-3xl">
                    <div className="bg-orange-500/20 border border-orange-400/30 w-16 h-16 rounded-xl flex items-center justify-center shrink-0">
                      <ServiceIcon name={service.icon} className="w-8 h-8 text-orange-400" />
                    </div>
                    <div>
                      <span className="inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-orange-500/20 text-orange-300 mb-2">
                        Tailored Solution
                      </span>
                      <h3 className="text-2xl sm:text-3xl font-bold text-white mb-2">
                        {service.title}
                      </h3>
                      <p className="text-slate-300 text-base leading-relaxed">
                        {service.description}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-3 shrink-0">
                    <div className="text-xl font-bold text-orange-400">
                      {service.price_label}
                    </div>
                    <button
                      type="button"
                      onClick={scrollToContact}
                      className="w-full sm:w-auto px-7 py-3 rounded-xl bg-orange-500 text-white font-bold flex items-center justify-center gap-2 hover:bg-orange-600 transition-colors shadow-md"
                    >
                      <MessageSquare className="w-4 h-4" />
                      Request Quote
                    </button>
                  </div>
                </div>
              );
            }
            return (
              <div
                key={service.id}
                className="bg-surface p-8 rounded-xl shadow-sm border border-border hover:shadow-md transition-all duration-300 flex flex-col"
              >
                <div className="mb-6 bg-blue-50 w-16 h-16 rounded-lg flex items-center justify-center">
                  <ServiceIcon name={service.icon} className="w-8 h-8 text-primary" />
                </div>

                <h3 className="text-xl font-bold text-text-main mb-3">{service.title}</h3>
                <p className="text-text-muted mb-6 grow">{service.description}</p>

                <div className="border-t border-border pt-4 mt-auto space-y-3">
                  <div className="text-lg font-semibold text-primary">
                    {service.price_label}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddToCart(service)}
                    className="w-full py-2.5 px-4 rounded-lg bg-primary text-white font-semibold flex items-center justify-center gap-2 hover:bg-primary-hover transition-colors shadow-xs"
                  >
                    <ShoppingCart className="w-4 h-4" />
                    Add to Cart
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
