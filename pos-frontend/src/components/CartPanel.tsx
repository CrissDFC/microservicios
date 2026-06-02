import { useCallback, useRef } from 'react'
import { CartRow } from './CartRow'
import { useCart } from '../state/CartContext'
import styles from './Pos.module.css'

export function EmptyCartMessage() {
  return (
    <div className={styles.emptyCart}>
      <p>Escanee o busque un producto para iniciar la venta</p>
    </div>
  )
}

export function CartTable() {
  const { state, dispatch } = useCart()
  const tableRef = useRef<HTMLDivElement>(null)

  // Arrow key navigation between rows
  const handleTableKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    const rows = Array.from(
      tableRef.current?.querySelectorAll<HTMLElement>('[data-cart-row]') ?? []
    )
    const current = document.activeElement as HTMLElement
    const idx = rows.indexOf(current)

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      const next = rows[idx + 1]
      if (next) next.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      const prev = rows[idx - 1]
      if (prev) prev.focus()
    }
  }, [])

  if (state.items.length === 0) return <EmptyCartMessage />

  return (
    <div
      ref={tableRef}
      role="table"
      aria-label="Carrito de venta"
      onKeyDown={handleTableKeyDown}
    >
      <div role="row" className={styles.cartHeader}>
        <span role="columnheader">Producto</span>
        <span role="columnheader">Código</span>
        <span role="columnheader" className={styles.number}>Cant.</span>
        <span role="columnheader" className={styles.number}>Precio</span>
        <span role="columnheader" className={styles.number}>Subtotal</span>
        <span role="columnheader"> </span>
      </div>
      {state.items.map((item) => (
        <CartRow
          key={item.product.productId}
          item={item}
          onUpdateQuantity={(productId, quantity) =>
            dispatch({ type: 'UPDATE_QTY', productId, quantity })
          }
          onRemove={(productId) => dispatch({ type: 'REMOVE_ITEM', productId })}
        />
      ))}
    </div>
  )
}

export function CartPanel() {
  return (
    <section className={styles.cartPanel} aria-label="Zona de carrito">
      <CartTable />
    </section>
  )
}
