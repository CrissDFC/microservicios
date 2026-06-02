import { describe, it, expect } from 'vitest'
import { validateQuantity } from './validators'

describe('validateQuantity', () => {
  const ERROR_MSG = 'La cantidad debe ser un número entero entre 1 y 9999'

  // --- Valid cases ---
  it('returns valid for integer 1 (lower bound)', () => {
    expect(validateQuantity(1)).toEqual({ valid: true })
  })

  it('returns valid for integer 9999 (upper bound)', () => {
    expect(validateQuantity(9999)).toEqual({ valid: true })
  })

  it('returns valid for a mid-range integer', () => {
    expect(validateQuantity(500)).toEqual({ valid: true })
  })

  it('returns valid for numeric string "1"', () => {
    expect(validateQuantity('1')).toEqual({ valid: true })
  })

  it('returns valid for numeric string "9999"', () => {
    expect(validateQuantity('9999')).toEqual({ valid: true })
  })

  // --- Invalid: null / undefined ---
  it('returns invalid for null', () => {
    expect(validateQuantity(null)).toEqual({ valid: false, message: ERROR_MSG })
  })

  it('returns invalid for undefined', () => {
    expect(validateQuantity(undefined)).toEqual({ valid: false, message: ERROR_MSG })
  })

  // --- Invalid: non-numeric strings ---
  it('returns invalid for "abc"', () => {
    expect(validateQuantity('abc')).toEqual({ valid: false, message: ERROR_MSG })
  })

  it('returns invalid for empty string', () => {
    expect(validateQuantity('')).toEqual({ valid: false, message: ERROR_MSG })
  })

  // --- Invalid: decimals ---
  it('returns invalid for float 2.5', () => {
    expect(validateQuantity(2.5)).toEqual({ valid: false, message: ERROR_MSG })
  })

  it('returns invalid for string "2.5"', () => {
    expect(validateQuantity('2.5')).toEqual({ valid: false, message: ERROR_MSG })
  })

  // --- Invalid: zero and negatives ---
  it('returns invalid for 0', () => {
    expect(validateQuantity(0)).toEqual({ valid: false, message: ERROR_MSG })
  })

  it('returns invalid for -1', () => {
    expect(validateQuantity(-1)).toEqual({ valid: false, message: ERROR_MSG })
  })

  // --- Invalid: out of range ---
  it('returns invalid for 10000', () => {
    expect(validateQuantity(10000)).toEqual({ valid: false, message: ERROR_MSG })
  })

  // --- Invalid: booleans ---
  it('returns invalid for true', () => {
    expect(validateQuantity(true)).toEqual({ valid: false, message: ERROR_MSG })
  })

  it('returns invalid for false', () => {
    expect(validateQuantity(false)).toEqual({ valid: false, message: ERROR_MSG })
  })

  // --- Invalid: objects and arrays ---
  it('returns invalid for an object', () => {
    expect(validateQuantity({})).toEqual({ valid: false, message: ERROR_MSG })
  })

  it('returns invalid for an array', () => {
    expect(validateQuantity([1])).toEqual({ valid: false, message: ERROR_MSG })
  })
})
