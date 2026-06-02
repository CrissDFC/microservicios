import { useEffect, useState } from 'react'
import type { CartItem, SaleResponse } from '../types'
import type { PaymentInfo } from './PaymentModal'
import styles from './Pos.module.css'

const METHOD_LABELS: Record<string, string> = {
  efectivo: 'Efectivo',
  tarjeta: 'Tarjeta',
  transferencia: 'Transferencia',
}

interface TicketModalProps {
  sale: SaleResponse
  items: CartItem[]
  payment: PaymentInfo
  onClose: () => void
}

export function TicketModal({ sale, items, payment, onClose }: TicketModalProps) {
  const [canClose, setCanClose] = useState(false)

  useEffect(() => {
    const t = window.setTimeout(() => setCanClose(true), 3000)
    return () => window.clearTimeout(t)
  }, [])

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape' || e.key === 'Enter') {
        if (canClose) { e.preventDefault(); onClose() }
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [canClose, onClose])

  const nameById = new Map(items.map((i) => [i.product.productId, i.product.name]))
  const dateStr = new Date(sale.createdAt).toLocaleString('es-CO', {
    dateStyle: 'short',
    timeStyle: 'short',
  })

  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-label="Ticket">
      <div className={styles.modal}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>Mini Market POS</h2>
          <span className={styles.ticketDate}>{dateStr}</span>
        </div>
        <div className={styles.modalBody}>
          <p className={styles.ticketSaleId}>Factura #{sale.saleId}</p>

          <div className={styles.ticketTable}>
            {sale.detail.items.map((item) => (
              <div className={styles.ticketRow} key={item.productId}>
                <span className={styles.ticketItemName}>
                  {nameById.get(item.productId) ?? item.productId}
                </span>
                <span className={styles.number}>x{item.quantity}</span>
                <span className={styles.number}>${item.subtotal.toFixed(2)}</span>
              </div>
            ))}
          </div>

          <div className={styles.totalDisplay}>
            <span className={styles.totalLabel}>Total</span>
            <span className={styles.totalValue}>${sale.totalPrice.toFixed(2)}</span>
          </div>

          <div className={styles.paymentSummary}>
            {payment.splits.map((s) => (
              <div key={s.method} className={styles.paymentRow}>
                <span className={styles.paymentLabel}>{METHOD_LABELS[s.method] ?? s.method}</span>
                <span className={styles.paymentValue}>${s.amount.toFixed(2)}</span>
              </div>
            ))}
            {payment.change > 0 && (
              <div className={styles.paymentRow}>
                <span className={styles.paymentLabel}>Cambio</span>
                <span className={`${styles.paymentValue} ${styles.changePositive}`}>
                  ${payment.change.toFixed(2)}
                </span>
              </div>
            )}
          </div>

          <div className={styles.formActions}>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={!canClose}
              onClick={onClose}
              autoFocus
            >
              {canClose ? 'Cerrar (Enter/Esc)' : 'Cerrando en 3s...'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
