import React, { useRef, useState } from 'react'
import type { Product } from '../types/index'
import { SearchInput } from './SearchInput'
import { ResultList } from './ResultList'
import styles from './SearchPanel.module.css'

interface SearchPanelProps {
  onProductSelected: (product: Product, quantity: number) => void
  searchInputRef?: React.RefObject<HTMLInputElement>
  quantityRef?: React.RefObject<HTMLInputElement>
  addButtonRef?: React.RefObject<HTMLButtonElement>
  onResultListOpenChange?: (open: boolean) => void
  onSearchPendingChange?: (pending: boolean) => void
  closeResultsSignal?: number
}

/**
 * Barcode-scanner style panel:
 * - Single result → immediately added to cart (qty 1) and focus returns to search
 * - Multiple results → show navigable dropdown
 * - No results → show message, keep focus on search
 */
export function SearchPanel({
  onProductSelected,
  searchInputRef,
  quantityRef: _quantityRef,
  addButtonRef: _addButtonRef,
  onResultListOpenChange,
  onSearchPendingChange,
  closeResultsSignal,
}: SearchPanelProps) {
  const [results, setResults] = useState<Product[]>([])
  const [showResults, setShowResults] = useState(false)
  const [noResults, setNoResults] = useState(false)
  const internalRef = useRef<HTMLInputElement>(null)

  function handleSingleResult(product: Product) {
    // Barcode scanner behavior: single match → add qty 1 immediately, refocus search
    setResults([])
    setShowResults(false)
    onResultListOpenChange?.(false)
    setNoResults(false)
    onProductSelected(product, 1)
    searchInputRef?.current?.focus()
  }

  function handleMultipleResults(products: Product[]) {
    setResults(products)
    setShowResults(true)
    onResultListOpenChange?.(true)
    setNoResults(false)
  }

  function handleNoResults() {
    setResults([])
    setShowResults(false)
    onResultListOpenChange?.(false)
    setNoResults(true)
  }

  function handleSelectFromList(product: Product) {
    setResults([])
    setShowResults(false)
    onResultListOpenChange?.(false)
    setNoResults(false)
    onProductSelected(product, 1)
    // Small delay so the result list closes before refocusing
    window.setTimeout(() => searchInputRef?.current?.focus(), 50)
  }

  function handleCloseList() {
    setShowResults(false)
    onResultListOpenChange?.(false)
  }

  React.useEffect(() => {
    if (closeResultsSignal !== undefined) handleCloseList()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closeResultsSignal])

  return (
    <div className={styles.panel}>
      <SearchInput
        onSingleResult={handleSingleResult}
        onMultipleResults={handleMultipleResults}
        onNoResults={handleNoResults}
        inputRef={searchInputRef ?? internalRef}
        onSearchPendingChange={onSearchPendingChange}
      />

      {noResults && (
        <p className={styles.noResults} role="status">
          Producto no encontrado
        </p>
      )}

      {showResults && results.length > 0 && (
        <div className={styles.resultListWrapper}>
          <ResultList
            products={results}
            onSelect={handleSelectFromList}
            onClose={handleCloseList}
          />
        </div>
      )}
    </div>
  )
}
