// src/context/CartContext.jsx
import { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';

const CART_KEY = 'chriscam_cart_v1';
const CartContext = createContext(null);

function loadInitialCart() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(loadInitialCart);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(items));
    } catch {
      // ignore storage errors
    }
  }, [items]);

  const addItem = useCallback((service) => {
    if (!service || service.billing_type === 'custom' || !service.price_cents) {
      return;
    }
    setItems((prev) => {
      const existing = prev.find((it) => it.id === service.id);
      if (existing) {
        return prev.map((it) =>
          it.id === service.id ? { ...it, quantity: Math.min(20, it.quantity + 1) } : it
        );
      }
      return [
        ...prev,
        {
          id: service.id,
          title: service.title,
          price_cents: Number(service.price_cents),
          price_label: service.price_label,
          billing_type: service.billing_type,
          icon: service.icon,
          quantity: 1,
        },
      ];
    });
    setIsOpen(true);
  }, []);

  const updateQuantity = useCallback((serviceId, quantity) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((it) => it.id !== serviceId));
      return;
    }
    setItems((prev) =>
      prev.map((it) => (it.id === serviceId ? { ...it, quantity: Math.min(20, quantity) } : it))
    );
  }, []);

  const removeItem = useCallback((serviceId) => {
    setItems((prev) => prev.filter((it) => it.id !== serviceId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const totals = useMemo(() => {
    const itemCount = items.reduce((sum, it) => sum + it.quantity, 0);
    const subtotalCents = items.reduce((sum, it) => sum + it.price_cents * it.quantity, 0);
    const hasRecurring = items.some((it) => it.billing_type === 'monthly');
    return { itemCount, subtotalCents, hasRecurring };
  }, [items]);

  const value = {
    items,
    isOpen,
    setIsOpen,
    addItem,
    updateQuantity,
    removeItem,
    clearCart,
    ...totals,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
