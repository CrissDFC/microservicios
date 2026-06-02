import { useEffect, useState } from 'react'
import { registerProduct } from '../services/api'
import { validateProductName, validateProductPrice, validateProductStock } from '../utils/productValidator'
import styles from './Pos.module.css'

interface RegisterProductModalProps {
  open: boolean
  onClose: () => void
}

export function RegisterProductModal({ open, onClose }: RegisterProductModalProps) {
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [stock, setStock] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, open])

  if (!open) return null

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage(null)
    setError(null)

    const nameError = validateProductName(name)
    const priceError = validateProductPrice(price)
    const stockError = validateProductStock(stock)
    const firstError = nameError ?? priceError ?? stockError
    if (firstError) {
      setError(firstError)
      return
    }

    setIsSubmitting(true)
    try {
      await registerProduct({
        name: name.trim(),
        price: Number(price),
        stock: Number(stock),
      })
      setMessage('Producto registrado')
      setName('')
      setPrice('')
      setStock('')
    } catch (err) {
      const apiError = (err as { response?: { data?: { error?: string } } }).response?.data?.error
      setError(apiError ?? 'No se pudo registrar el producto')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-label="Registrar producto">
      <div className={styles.modal}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>Registrar producto</h2>
          <button type="button" className={styles.iconButton} onClick={onClose} aria-label="Cerrar registro">
            x
          </button>
        </div>
        <form className={styles.modalBody} onSubmit={handleSubmit}>
          <label className={styles.field}>
            Nombre
            <input value={name} onChange={(event) => setName(event.target.value)} autoFocus />
          </label>
          <label className={styles.field}>
            Precio
            <input inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} />
          </label>
          <label className={styles.field}>
            Stock
            <input inputMode="numeric" value={stock} onChange={(event) => setStock(event.target.value)} />
          </label>
          {message && <p className={styles.success}>{message}</p>}
          {error && <p className={styles.formError} role="alert">{error}</p>}
          <div className={styles.formActions}>
            <button type="button" className={styles.secondaryButton} onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className={styles.primaryButton} disabled={isSubmitting}>
              {isSubmitting ? 'Registrando...' : 'Registrar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
