import type { CartState, CartAction } from '../types';

/** Initial state for the cart reducer. */
export const initialCartState: CartState = {
  items: [],
  total: 0,
};

/** Rounds a number to 2 decimal places. */
function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Recalculates the cart total from all item subtotals. */
function recalculateTotal(items: CartState['items']): number {
  return round2(items.reduce((sum, item) => sum + item.subtotal, 0));
}

/**
 * Cart reducer managing ADD_ITEM, UPDATE_QTY, REMOVE_ITEM, and CLEAR_CART actions.
 *
 * Rules:
 * - Subtotals and total are rounded to 2 decimal places.
 * - ADD_ITEM with an existing product merges quantities if combined qty ≤ 9999; otherwise no-op.
 * - CLEAR_CART resets to { items: [], total: 0 }.
 */
export function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'ADD_ITEM': {
      const { product, quantity } = action;
      const existingIndex = state.items.findIndex(
        (item) => item.product.productId === product.productId
      );

      if (existingIndex !== -1) {
        // Product already in cart — merge if within limit
        const existingQty = state.items[existingIndex].quantity;
        const newQty = existingQty + quantity;

        if (newQty > 9999) {
          // Overflow — leave state unchanged
          return state;
        }

        const updatedItems = state.items.map((item, index) => {
          if (index !== existingIndex) return item;
          const subtotal = round2(newQty * item.product.price);
          return { ...item, quantity: newQty, subtotal };
        });

        return {
          items: updatedItems,
          total: recalculateTotal(updatedItems),
        };
      }

      // New product — append to cart
      const subtotal = round2(quantity * product.price);
      const newItems = [...state.items, { product, quantity, subtotal }];

      return {
        items: newItems,
        total: recalculateTotal(newItems),
      };
    }

    case 'UPDATE_QTY': {
      const { productId, quantity } = action;
      const updatedItems = state.items.map((item) => {
        if (item.product.productId !== productId) return item;
        const subtotal = round2(quantity * item.product.price);
        return { ...item, quantity, subtotal };
      });

      return {
        items: updatedItems,
        total: recalculateTotal(updatedItems),
      };
    }

    case 'REMOVE_ITEM': {
      const filteredItems = state.items.filter(
        (item) => item.product.productId !== action.productId
      );

      return {
        items: filteredItems,
        total: recalculateTotal(filteredItems),
      };
    }

    case 'CLEAR_CART': {
      return { items: [], total: 0 };
    }

    default:
      return state;
  }
}
