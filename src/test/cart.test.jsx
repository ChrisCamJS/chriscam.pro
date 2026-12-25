import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { CartProvider, useCart } from '../context/CartContext';
import { formatCurrency } from '../services/api';

const wrapper = ({ children }) => <CartProvider>{children}</CartProvider>;

describe('CartContext', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('adds one-time and recurring services and computes totals accurately', () => {
    const { result } = renderHook(() => useCart(), { wrapper });

    act(() => {
      result.current.addItem({
        id: 2,
        title: 'Single-Page Landing Site',
        price_cents: 9900,
        price_label: 'Starts at $99',
        billing_type: 'one_time',
        icon: 'LayoutTemplate',
      });
      result.current.addItem({
        id: 9,
        title: 'Ongoing Maintenance',
        price_cents: 9900,
        price_label: 'Starts at $99/mo',
        billing_type: 'monthly',
        icon: 'Wrench',
      });
    });

    expect(result.current.itemCount).toBe(2);
    expect(result.current.subtotalCents).toBe(19800);
    expect(result.current.hasRecurring).toBe(true);
  });

  it('ignores custom quote services without a fixed price', () => {
    const { result } = renderHook(() => useCart(), { wrapper });

    act(() => {
      result.current.addItem({
        id: 10,
        title: 'The Enterprise Solution',
        price_cents: 0,
        billing_type: 'custom',
      });
    });

    expect(result.current.itemCount).toBe(0);
    expect(result.current.subtotalCents).toBe(0);
  });

  it('formats currency correctly', () => {
    expect(formatCurrency(9900)).toBe('$99');
    expect(formatCurrency(79999)).toBe('$799.99');
  });
});
