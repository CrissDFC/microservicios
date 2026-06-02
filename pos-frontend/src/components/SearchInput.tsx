import React, { useRef, useState } from 'react'
import type { Product } from '../types/index'
import { validateSearchTerm } from '../utils/searchValidation'
import { searchProducts } from '../services/api'
import styles from './SearchInput.module.css'

interface SearchInputProps {
  onSingleResult: (product: Product) => void
  onMultipleResults: (products: Product[]) => void
  onNoResults: () => void
  inputRef?: React.RefObject<HTMLInputElement>
  onSearchPendingChange?: (pending: boolean) => void
}

export function SearchInput({
  onSingleResult,
  onMultipleResults,
  onNoResults,
  inputRef,
  onSearchPendingChange,
}: SearchInputProps) {
  const [term, setTerm] = useState('')
  const [searchError, setSearchError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const internalRef = useRef<HTMLInputElement>(null)
  const ref = inputRef ?? internalRef

  async function handleSearch() {
    const trimmed = term.trim()
    const validation = validateSearchTerm(trimmed)
    if (!validation.valid) {
      setSearchError(null)
      return
    }
    setSearchError(null)
    setIsLoading(true)
    onSearchPendingChange?.(true)

    try {
      const results = await searchProducts(trimmed)
      if (results.length === 0) {
        onNoResults()
        // Keep term so user sees what was searched
      } else if (results.length === 1) {
        // Clear field immediately so user can scan next product
        setTerm('')
        setSearchError(null)
        onSingleResult(results[0])
        // Refocus for next scan
        window.setTimeout(() => {
          ref.current?.focus()
          ref.current?.select()
        }, 50)
      } else {
        onMultipleResults(results)
      }
    } catch {
      setSearchError('Error al buscar. Intente de nuevo.')
    } finally {
      setIsLoading(false)
      onSearchPendingChange?.(false)
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleSearch()
    }
  }

  return (
    <div className={styles.container}>
      <div className={styles.inputRow}>
        <input
          ref={ref}
          type="text"
          className={styles.input}
          placeholder="Escanear código o buscar por nombre..."
          value={term}
          onChange={(e) => {
            setTerm(e.target.value)
            setSearchError(null)
          }}
          onKeyDown={handleKeyDown}
          aria-label="Buscar producto"
          disabled={isLoading}
          autoFocus
        />
        <button
          className={styles.button}
          onClick={handleSearch}
          disabled={isLoading}
          tabIndex={-1}
          aria-label="Buscar"
        >
          {isLoading ? '...' : 'Buscar'}
        </button>
      </div>
      {searchError && (
        <p className={styles.searchError} role="alert">
          {searchError}
        </p>
      )}
    </div>
  )
}
