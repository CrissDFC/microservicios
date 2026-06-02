import React, { createContext, useContext, useReducer } from 'react';
import { cartReducer, initialCartState } from './cartReducer';
import type { CartState, CartAction } from '../types';

// ---------------------------------------------------------------------------
// Context type
// ---------------------------------------------------------------------------

interface CartContextValue {
  state: CartState;
  dispatch: React.Dispatch<CartAction>;
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

export const CartContext = createContext<CartContextValue | null>(null);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

interface CartProviderProps {
  children: React.ReactNode;
}

/**
 * Wraps the application (or a subtree) with the CartContext, providing
 * cart state and dispatch via useReducer.
 */
export function CartProvider({ children }: CartProviderProps) {
  const [state, dispatch] = useReducer(cartReducer, initialCartState);

  return (
    <CartContext.Provider value={{ state, dispatch }}>
      {children}
    </CartContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Custom hook
// ---------------------------------------------------------------------------

/**
 * Returns the current CartContext value.
 * Throws if called outside of a CartProvider.
 */
export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (context === null) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
