import { useEffect, useRef, useState } from 'react'
import styles from './Pos.module.css'

export type PaymentMethod = 'efectivo' | 'tarjeta' | 'transferencia'

export interface PaymentSplit {
  method: PaymentMethod
  amount: number
}

export interface PaymentInfo {
  splits: PaymentSplit[]
  totalPaid: number
  change: number
}

interface PaymentModalProps {
  total: number
  onConfirm: (info: PaymentInfo) => void
  onCancel: () => void
}

const METHOD_LABELS: Record<PaymentMethod, string> = {
  efectivo: '💵 Efectivo',
  tarjeta: '💳 Tarjeta',
  transferencia: '📲 Transferencia',
}

const METHODS: PaymentMethod[] = ['efectivo', 'tarjeta', 'transferencia']

function round2(n: number) {
  return Math.round(n * 100) / 100
}

/**
 * Payment modal with split payment support.
 * Each method can receive a partial amount; the sum must cover the total.
 * Cash shows change if overpaid.
 */
export function PaymentModal({ total, onConfirm, onCancel }: PaymentModalProps) {
  // amounts[method] = string value of input
  const [amounts, setAmounts] = useState<Record<PaymentMethod, string>>({
    efectivo: total.toFixed(2),
    tarjeta: '',
    transferencia: '',
  })
  const [error, setError] = useState<string | null>(null)
  const firstRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    firstRef.current?.focus()
    firstRef.current?.select()
  }, [])

  const parsed: Record<PaymentMethod, number> = {
    efectivo: parseFloat(amounts.efectivo) || 0,
    tarjeta: parseFloat(amounts.tarjeta) || 0,
    transferencia: parseFloat(amounts.transferencia) || 0,
  }

  const totalPaid = round2(parsed.efectivo + parsed.tarjeta + parsed.transferencia)
  const change = round2(Math.max(0, totalPaid - total))
  const remaining = round2(Math.max(0, total - totalPaid))

  function handleConfirm() {
    if (totalPaid < total) {
      setError(`Faltan $${remaining.toFixed(2)} por cubrir`)
      firstRef.current?.focus()
      return
    }
    const splits: PaymentSplit[] = METHODS
      .filter((m) => parsed[m] > 0)
      .map((m) => ({ method: m, amount: parsed[m] }))
    if (splits.length === 0) {
      setError('Ingrese al menos un monto')
      firstRef.current?.focus()
      return
    }
    setError(null)
    onConfirm({ splits, totalPaid, change })
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') { e.preventDefault(); handleConfirm() }
    if (e.key === 'Escape') { e.preventDefault(); onCancel() }
  }

  function setAmount(method: PaymentMethod, value: string) {
    setAmounts((prev) => ({ ...prev, [method]: value }))
    setError(null)
  }

  // Quick-fill: fill remaining amount into a method
  function fillRemaining(method: PaymentMethod) {
    const otherTotal = round2(
      METHODS.filter((m) => m !== method).reduce((s, m) => s + (parseFloat(amounts[m]) || 0), 0)
    )
    const needed = round2(Math.max(0, total - otherTotal))
    setAmounts((prev) => ({ ...prev, [method]: needed > 0 ? needed.toFixed(2) : '' }))
    setError(null)
  }

  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-label="Cobro">
      <div className={styles.modal} onKeyDown={handleKeyDown}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>Cobro</h2>
          <span className={styles.totalValue}>${total.toFixed(2)}</span>
        </div>
        <div className={styles.modalBody}>

          {METHODS.map((method, idx) => (
            <div key={method} className={styles.splitRow}>
              <span className={styles.methodLabel}>{METHOD_LABELS[method]}</span>
              <div className={styles.splitInputGroup}>
                <input
                  ref={idx === 0 ? firstRef : undefined}
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="0.00"
                  className={styles.paymentInput}
                  value={amounts[method]}
                  onChange={(e) => setAmount(method, e.target.value)}
                  aria-label={`Monto ${method}`}
                />
                <button
                  type="button"
                  className={styles.fillButton}
                  onClick={() => fillRemaining(method)}
                  title="Cubrir restante"
                  tabIndex={-1}
                >
                  ↑resto
                </button>
              </div>
            </div>
          ))}

          <div className={styles.paymentSummary}>
            <div className={styles.paymentRow}>
              <span className={styles.paymentLabel}>Total cobrado</span>
              <span className={`${styles.paymentValue} ${totalPaid >= total ? styles.changePositive : ''}`}>
                ${totalPaid.toFixed(2)}
              </span>
            </div>
            {remaining > 0 && (
              <div className={styles.paymentRow}>
                <span className={styles.paymentLabel}>Pendiente</span>
                <span className={styles.paymentValue} style={{ color: '#b91c1c' }}>
                  ${remaining.toFixed(2)}
                </span>
              </div>
            )}
            {change > 0 && (
              <div className={styles.paymentRow}>
                <span className={styles.paymentLabel}>Cambio (efectivo)</span>
                <span className={`${styles.paymentValue} ${styles.changePositive}`}>
                  ${change.toFixed(2)}
                </span>
              </div>
            )}
          </div>

          {error && <p className={styles.errorMessage} role="alert">{error}</p>}

          <div className={styles.formActions}>
            <button type="button" className={styles.secondaryButton} onClick={onCancel}>
              Cancelar (Esc)
            </button>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={handleConfirm}
              disabled={totalPaid < total}
            >
              Confirmar (Enter)
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
