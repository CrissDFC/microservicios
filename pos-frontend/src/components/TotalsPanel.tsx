import styles from './Pos.module.css'

interface TotalDisplayProps {
  total: number
  hidden: boolean
}

export function TotalDisplay({ total, hidden }: TotalDisplayProps) {
  if (hidden) return null

  return (
    <div className={styles.totalDisplay} aria-live="polite">
      <span className={styles.totalLabel}>Total</span>
      <span className={styles.totalValue}>${total.toFixed(2)}</span>
    </div>
  )
}

interface ConfirmButtonProps {
  disabled: boolean
  isSubmitting: boolean
  onConfirm: () => void
}

export function ConfirmButton({ disabled, isSubmitting, onConfirm }: ConfirmButtonProps) {
  return (
    <button
      type="button"
      className={styles.primaryButton}
      disabled={disabled || isSubmitting}
      onClick={onConfirm}
    >
      {isSubmitting ? 'Confirmando...' : 'Confirmar venta'}
    </button>
  )
}

interface TotalsPanelProps {
  total: number
  cartEmpty: boolean
  isSubmitting: boolean
  onConfirm: () => void
}

export function TotalsPanel({ total, cartEmpty, isSubmitting, onConfirm }: TotalsPanelProps) {
  return (
    <section className={styles.totalsZone} aria-label="Totales y acciones">
      <TotalDisplay total={total} hidden={cartEmpty} />
      <ConfirmButton disabled={cartEmpty} isSubmitting={isSubmitting} onConfirm={onConfirm} />
    </section>
  )
}
