import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { validateProductName, validateProductPrice, validateProductStock } from './productValidator'

describe('product registration validators', () => {
  // Feature: pos-frontend, Property 14: Whitespace name rejected
  it('rejects empty or whitespace-only product names', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^\s*$/), (name) => {
        expect(validateProductName(name)).not.toBeNull()
      }),
    )
  })

  // Feature: pos-frontend, Property 15: Invalid price rejected
  it('rejects non-positive, non-numeric, and over-precision prices', () => {
    const invalidDecimal = fc.integer({ min: 1, max: 999_999 }).map((value) => `${value}.123`)
    fc.assert(
      fc.property(
        fc.oneof(fc.float({ max: 0, noNaN: true }), invalidDecimal, fc.string().filter((value) => Number.isNaN(Number(value)))),
        (price) => {
          expect(validateProductPrice(price)).not.toBeNull()
        },
      ),
    )
  })

  // Feature: pos-frontend, Property 16: Invalid stock rejected
  it('rejects negative, decimal, and non-numeric stock values', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.integer({ max: -1 }),
          fc.double({ min: 0.1, max: 9999.9, noNaN: true }).filter((value) => !Number.isInteger(value)),
          fc.string().filter((value) => Number.isNaN(Number(value))),
        ),
        (stock) => {
          expect(validateProductStock(stock)).not.toBeNull()
        },
      ),
    )
  })
})
