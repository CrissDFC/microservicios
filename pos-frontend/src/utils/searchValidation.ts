import type { ValidationResult } from '../types/index'

/**
 * Validates that a search term is non-empty and not whitespace-only.
 *
 * Returns `{ valid: false, message }` for:
 *   - empty string
 *   - strings composed entirely of whitespace characters
 *
 * Returns `{ valid: true }` for any string with at least one non-whitespace character.
 *
 * Validates: Requirement 1.8
 */
export function validateSearchTerm(term: string): ValidationResult {
  if (term.trim().length === 0) {
    return { valid: false, message: 'Ingrese un término de búsqueda' }
  }
  return { valid: true }
}
