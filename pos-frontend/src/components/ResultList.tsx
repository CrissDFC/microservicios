import React, { useEffect, useRef, useState } from 'react'
import type { Product } from '../types/index'
import styles from './ResultList.module.css'

interface ResultListProps {
  products: Product[]
  onSelect: (product: Product) => void
  onClose: () => void
}

/**
 * Keyboard-navigable dropdown list of search results.
 * Arrow keys move selection; Enter selects; Escape closes.
 * Mouse click also selects.
 *
 * Validates: Requirements 1.5, 4.1, 4.5
 */
export function ResultList({ products, onSelect, onClose }: ResultListProps) {
  const [selectedIndex, setSelectedIndex] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)

  // Focus the list when it mounts so keyboard events work immediately
  useEffect(() => {
    listRef.current?.focus()
  }, [])

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      // No wrap at last item (Requirement 4.5)
      setSelectedIndex((i) => Math.min(i + 1, products.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      // No wrap at first item (Requirement 4.5)
      setSelectedIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (products[selectedIndex]) {
        onSelect(products[selectedIndex])
      }
    } else if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    }
  }

  if (products.length === 0) return null

  return (
    <ul
      ref={listRef}
      className={styles.list}
      role="listbox"
      aria-label="Resultados de búsqueda"
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      {products.map((product, index) => (
        <li
          key={product.productId}
          role="option"
          aria-selected={index === selectedIndex}
          className={`${styles.item} ${index === selectedIndex ? styles.selected : ''}`}
          onClick={() => onSelect(product)}
          onMouseEnter={() => setSelectedIndex(index)}
        >
          <span className={styles.name}>{product.name}</span>
          <span className={styles.meta}>
            <span className={styles.id}>{product.productId}</span>
            <span className={styles.price}>${product.price.toFixed(2)}</span>
            <span className={styles.stock}>Stock: {product.stock}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
