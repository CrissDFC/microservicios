import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { validateQuantity } from './validators'

describe('validateQuantity properties', () => {
  it('rejects values outside the positive integer range', () => {
    // Feature: pos-frontend, Property 8: Invalid quantity rejected
    const invalidString = fc.string().filter((value) => {
      const trimmed = value.trim()
      return trimmed.length === 0 || !/^\d+$/.test(trimmed) || Number(trimmed) < 1 || Number(trimmed) > 9999
    })

    fc.assert(
      fc.property(
        fc.oneof(
          fc.double({ noNaN: true }).filter((value) => !Number.isInteger(value) || value < 1 || value > 9999),
          invalidString,
          fc.boolean(),
          fc.constant(null),
          fc.constant(undefined),
          fc.array(fc.integer(), { maxLength: 3 }),
          fc.record({ value: fc.integer() })
        ),
        (value) => {
          expect(validateQuantity(value).valid).toBe(false)
        }
      )
    )
  })
})
