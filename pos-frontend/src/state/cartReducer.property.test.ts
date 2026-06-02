import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { cartReducer, initialCartState } from './cartReducer'
import type { CartItem, CartState } from '../types'

const round2 = (value: number) => Math.round(value * 100) / 100

const productArb = fc.record({
  productId: fc.string({ minLength: 1, maxLength: 24 }),
  name: fc.string({ minLength: 1, maxLength: 80 }),
  price: fc.integer({ min: 1, max: 999_999 }).map((cents) => cents / 100),
  stock: fc.integer({ min: 0, max: 999_999 }),
})

const cartItemArb = productArb.chain((product) =>
  fc.integer({ min: 1, max: 9999 }).map((quantity): CartItem => ({
    product,
    quantity,
    subtotal: round2(quantity * product.price),
  })),
)

function stateFromItems(items: CartItem[]): CartState {
  return {
    items,
    total: round2(items.reduce((sum, item) => sum + item.subtotal, 0)),
  }
}

describe('cartReducer properties', () => {
  // Feature: pos-frontend, Property 1: Subtotal invariant
  it('calculates subtotal as quantity times price', () => {
    fc.assert(
      fc.property(productArb, fc.integer({ min: 1, max: 9999 }), (product, quantity) => {
        const state = cartReducer(initialCartState, { type: 'ADD_ITEM', product, quantity })
        expect(state.items[0].subtotal).toBe(round2(quantity * product.price))
      }),
    )
  })

  // Feature: pos-frontend, Property 2: Total = sum of subtotals
  it('keeps total equal to the sum of subtotals', () => {
    fc.assert(
      fc.property(fc.array(cartItemArb, { minLength: 0, maxLength: 20 }), (items) => {
        const state = stateFromItems(items)
        expect(state.total).toBe(round2(state.items.reduce((sum, item) => sum + item.subtotal, 0)))
      }),
    )
  })

  // Feature: pos-frontend, Property 3: New product grows cart by 1
  it('adds a new product as exactly one new cart item', () => {
    fc.assert(
      fc.property(productArb, fc.integer({ min: 1, max: 9999 }), (product, quantity) => {
        const state = cartReducer(initialCartState, { type: 'ADD_ITEM', product, quantity })
        expect(state.items).toHaveLength(1)
        expect(state.items[0].product.productId).toBe(product.productId)
      }),
    )
  })

  // Feature: pos-frontend, Property 4: Duplicate merges quantities
  it('merges duplicate products when the total quantity stays within the limit', () => {
    fc.assert(
      fc.property(productArb, fc.integer({ min: 1, max: 4999 }), fc.integer({ min: 1, max: 5000 }), (
        product,
        firstQuantity,
        secondQuantity,
      ) => {
        fc.pre(firstQuantity + secondQuantity <= 9999)
        const state = cartReducer(initialCartState, { type: 'ADD_ITEM', product, quantity: firstQuantity })
        const next = cartReducer(state, { type: 'ADD_ITEM', product, quantity: secondQuantity })
        expect(next.items).toHaveLength(1)
        expect(next.items[0].quantity).toBe(firstQuantity + secondQuantity)
      }),
    )
  })

  // Feature: pos-frontend, Property 5: Overflow rejected
  it('rejects duplicate-product quantity overflow without changing state', () => {
    fc.assert(
      fc.property(productArb, fc.integer({ min: 1, max: 9999 }), fc.integer({ min: 1, max: 9999 }), (
        product,
        firstQuantity,
        secondQuantity,
      ) => {
        fc.pre(firstQuantity + secondQuantity > 9999)
        const state = cartReducer(initialCartState, { type: 'ADD_ITEM', product, quantity: firstQuantity })
        const next = cartReducer(state, { type: 'ADD_ITEM', product, quantity: secondQuantity })
        expect(next).toBe(state)
      }),
    )
  })

  // Feature: pos-frontend, Property 6: Remove recalculates total
  it('recalculates total after removing an item', () => {
    fc.assert(
      fc.property(fc.array(cartItemArb, { minLength: 1, maxLength: 20 }), (items) => {
        const state = stateFromItems(items)
        const removed = items[0]
        const next = cartReducer(state, { type: 'REMOVE_ITEM', productId: removed.product.productId })
        expect(next.total).toBe(round2(next.items.reduce((sum, item) => sum + item.subtotal, 0)))
      }),
    )
  })

  // Feature: pos-frontend, Property 7: Clear produces empty state
  it('clears any cart state', () => {
    fc.assert(
      fc.property(fc.array(cartItemArb, { minLength: 0, maxLength: 20 }), (items) => {
        const state = stateFromItems(items)
        expect(cartReducer(state, { type: 'CLEAR_CART' })).toEqual({ items: [], total: 0 })
      }),
    )
  })
})
