import { useEffect, useState } from 'react'
import { getSales } from '../services/api'
import type { SaleResponse } from '../types'
import styles from './Pos.module.css'

interface SalesHistoryProps {
  onClose: () => void
}

export function SalesHistory({ onClose }: SalesHistoryProps) {
  const [sales, setSales] = useState<SaleResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<SaleResponse | null>(null)

  useEffect(() => {
    getSales()
      .then((data) => {
        // Sort by createdAt descending (newest first)
        const sorted = [...data].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )
        setSales(sorted)
      })
      .catch(() => setError('No se pudo cargar el historial'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.preventDefault(); onClose() }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-label="Historial de ventas">
      <div className={styles.historyModal}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>Historial de facturas</h2>
          <button className={styles.secondaryButton} onClick={onClose}>Cerrar (Esc)</button>
        </div>
        <div className={styles.historyBody}>
          {/* Left panel: list of sales */}
          <div className={styles.historyList}>
            {loading && <p className={styles.paymentLabel}>Cargando...</p>}
            {error && <p className={styles.errorMessage}>{error}</p>}
            {!loading && !error && sales.length === 0 && (
              <p className={styles.paymentLabel}>No hay ventas registradas</p>
            )}
            {sales.map((sale) => (
              <button
                key={sale.saleId}
                type="button"
                className={`${styles.historyItem} ${selected?.saleId === sale.saleId ? styles.historyItemSelected : ''}`}
                onClick={() => setSelected(sale)}
              >
                <span className={styles.historySaleId}>#{sale.saleId}</span>
                <span className={styles.historyDate}>
                  {new Date(sale.createdAt).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })}
                </span>
                <span className={styles.historyTotal}>${sale.totalPrice.toFixed(2)}</span>
              </button>
            ))}
          </div>

          {/* Right panel: detail of selected sale */}
          <div className={styles.historyDetail}>
            {!selected ? (
              <p className={styles.paymentLabel}>Seleccione una factura para ver el detalle</p>
            ) : (
              <>
                <p className={styles.ticketSaleId}>Factura #{selected.saleId}</p>
                <p className={styles.ticketDate}>
                  {new Date(selected.createdAt).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' })}
                </p>
                <div className={styles.ticketTable}>
                  <div className={styles.ticketRow} style={{ fontWeight: 700, borderBottom: '1px solid #d8dee7' }}>
                    <span>Producto</span>
                    <span className={styles.number}>Cant.</span>
                    <span className={styles.number}>Subtotal</span>
                  </div>
                  {selected.detail.items.map((item) => (
                    <div className={styles.ticketRow} key={item.productId}>
                      <span>{item.productId}</span>
                      <span className={styles.number}>x{item.quantity}</span>
                      <span className={styles.number}>${item.subtotal.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
                <div className={styles.totalDisplay}>
                  <span className={styles.totalLabel}>Total</span>
                  <span className={styles.totalValue}>${selected.totalPrice.toFixed(2)}</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
