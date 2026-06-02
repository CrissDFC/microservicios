import type { ValidationResult } from '../types/index'

/**
 * Validates that a value is an integer in the range [1, 9999].
 *
 * Returns `{ valid: false, message }` for:
 *   - null / undefined
 *   - non-numeric strings (e.g. "abc")
 *   - decimal / float numbers (e.g. 2.5, "2.5")
 *   - zero or negative numbers
 *   - numbers greater than 9999
 *   - booleans, objects, arrays
 *
 * Returns `{ valid: true }` only for integers in [1, 9999].
 */
export function validateQuantity(value: unknown): ValidationResult {
  const ERROR_MSG = 'La cantidad debe ser un número entero entre 1 y 9999'

  if (value === null || value === undefined) return { valid: false, message: ERROR_MSG }

  // Booleans coerce to 0/1 via Number(), so reject them explicitly
  if (typeof value === 'boolean') return { valid: false, message: ERROR_MSG }

  // Arrays and objects (other than primitives) should be rejected
  if (typeof value === 'object') return { valid: false, message: ERROR_MSG }

  const num = Number(value)

  if (isNaN(num)) return { valid: false, message: ERROR_MSG }
  if (!Number.isInteger(num)) return { valid: false, message: ERROR_MSG }
  if (num < 1 || num > 9999) return { valid: false, message: ERROR_MSG }

  return { valid: true }
}
