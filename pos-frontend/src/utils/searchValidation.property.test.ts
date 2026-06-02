import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { validateSearchTerm } from './searchValidation'

describe('validateSearchTerm properties', () => {
  it('rejects empty and whitespace-only search terms', () => {
    // Feature: pos-frontend, Property 9: Empty search rejected
    fc.assert(
      fc.property(fc.stringMatching(/^\s*$/), (term) => {
        expect(validateSearchTerm(term).valid).toBe(false)
      })
    )
  })
})
