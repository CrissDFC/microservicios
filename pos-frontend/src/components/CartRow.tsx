import { useEffect, useState } from 'react'
import type { CartItem } from '../types'
import { validateQuantity } from '../utils/validators'
import styles from './Pos.module.css'

interface CartRowProps {
  item: CartItem
  onUpdateQuantity: (productId: string, quantity: number) => void
  onRemove: (productId: string) => void
}

export function CartRow({ item, onUpdateQuantity, onRemove }: CartRowProps) {
  const [editQty, setEditQty] = useState(String(item.quantity))
  const [error, setError] = useState<string | null>(null)
  const [isEditing, setIsEditing] = useState(false)

  // Keep local input in sync when external state changes
  // (e.g. same product scanned again → quantity incremented by reducer)
  useEffect(() => {
    if (!isEditing) {
      setEditQty(String(item.quantity))
    }
  }, [item.quantity, isEditing])

  function commitQuantity() {
    setIsEditing(false)
    const validation = validateQuantity(editQty)
    if (!validation.valid) {
      setError(validation.message ?? 'La cantidad debe ser un número entero entre 1 y 9999')
      setEditQty(String(item.quantity)) // revert to last valid value
      return
    }
    setError(null)
    onUpdateQuantity(item.product.productId, Number(editQty))
  }

  function handleRowKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      // Only remove if the row itself is focused, not the input inside
      if (e.target === e.currentTarget) {
        onRemove(item.product.productId)
      }
    }
  }

  function handleQuantityKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      commitQuantity()
    }
    if (e.key === 'Escape') {
      setEditQty(String(item.quantity))
      setIsEditing(false)
      setError(null)
    }
  }

  return (
    <div
      role="row"
      aria-label={`${item.product.name} ${item.product.productId}`}
      className={styles.cartRow}
      tabIndex={0}
      data-cart-row
      onKeyDown={handleRowKeyDown}
    >
      <span role="cell">{item.product.name}</span>
      <span role="cell" className={styles.productId}>{item.product.productId}</span>
      <span role="cell">
        <input
          className={styles.quantityInput}
          aria-label={`Cantidad de ${item.product.name}`}
          value={editQty}
          onChange={(e) => {
            setEditQty(e.target.value)
            setIsEditing(true)
          }}
          onFocus={() => setIsEditing(true)}
          onBlur={commitQuantity}
          onKeyDown={handleQuantityKeyDown}
        />
      </span>
      <span role="cell" className={styles.number}>${item.product.price.toFixed(2)}</span>
      <span role="cell" className={styles.number}>${item.subtotal.toFixed(2)}</span>
      <span role="cell">
        <button
          type="button"
          className={styles.iconButton}
          aria-label={`Eliminar ${item.product.name}`}
          tabIndex={-1}
          onClick={() => onRemove(item.product.productId)}
        >
          ✕
        </button>
      </span>
      {error && <p className={styles.rowError} role="alert">{error}</p>}
    </div>
  )
}
