import { useCallback, useEffect, useRef, useState } from 'react'
import { CartProvider, useCart } from './state/CartContext'
import { registerSale, onConnectivityChange, onLoadingChange, probeConnectivity } from './services/api'
import type { CartItem, Product, SaleResponse } from './types'
import { Header } from './components/Header'
import { SearchPanel } from './components/SearchPanel'
import { CartPanel } from './components/CartPanel'
import { TotalsPanel } from './components/TotalsPanel'
import { TicketModal } from './components/TicketModal'
import { RegisterProductModal } from './components/RegisterProductModal'
import { PaymentModal, type PaymentInfo } from './components/PaymentModal'
import { SalesHistory } from './components/SalesHistory'
import { ConnectivityBanner, LoadingIndicator } from './components/ConnectivityBanner'
import { HelpBar } from './components/HelpBar'
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts'
import styles from './components/Pos.module.css'

function delay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function AppContent() {
  const { state, dispatch } = useCart()
  const searchInputRef = useRef<HTMLInputElement>(null)
  const quantityRef = useRef<HTMLInputElement>(null)
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const searchingRef = useRef(false)
  const [isSalePending, setIsSalePending] = useState(false)
  const [connected, setConnected] = useState(true)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // ticket shown after successful sale
  const [ticket, setTicket] = useState<{ sale: SaleResponse; items: CartItem[]; payment: PaymentInfo } | null>(null)
  // payment modal shown before submitting sale
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [registerOpen, setRegisterOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [resultListOpen, setResultListOpen] = useState(false)
  const [closeResultsSignal, setCloseResultsSignal] = useState(0)

  useEffect(() => {
    const unsubConn = onConnectivityChange((value) => {
      if (value) window.setTimeout(() => setConnected(true), 2000)
      else setConnected(false)
    })
    const unsubLoad = onLoadingChange(setLoading)
    probeConnectivity().then((ok) => { if (!ok) setConnected(false) })
    return () => { unsubConn(); unsubLoad() }
  }, [])

  const focusSearch = useCallback(() => {
    searchInputRef.current?.focus()
  }, [])

  const handleSearchPendingChange = useCallback((pending: boolean) => {
    searchingRef.current = pending
  }, [])

  const handleAddProduct = useCallback((product: Product, quantity: number) => {
    const existing = state.items.find((item) => item.product.productId === product.productId)
    if (existing && existing.quantity + quantity > 9999) {
      setError('La cantidad debe ser un número entero entre 1 y 9999')
      return
    }
    dispatch({ type: 'ADD_ITEM', product, quantity })
    setError(null)
    setMessage(`${product.name} agregado`)
    window.setTimeout(() => setMessage(null), 1800)
  }, [dispatch, state.items])

  const clearCart = useCallback(() => {
    dispatch({ type: 'CLEAR_CART' })
    setMessage(null)
    setError(null)
  }, [dispatch])

  // Step 1: F12 / Confirm button → open payment modal
  const openPayment = useCallback(() => {
    if (state.items.length === 0 || isSalePending || paymentOpen) return
    setError(null)
    setPaymentOpen(true)
  }, [state.items.length, isSalePending, paymentOpen])

  // Step 2: Payment confirmed → submit sale to backend
  const handlePaymentConfirm = useCallback(async (payment: PaymentInfo) => {
    setPaymentOpen(false)
    setIsSalePending(true)
    setError(null)

    // Wait for any in-progress search to finish
    if (searchingRef.current) {
      setMessage('Esperando que termine la búsqueda...')
      while (searchingRef.current) await delay(50)
      setMessage(null)
    }

    const itemsSnapshot = state.items
    try {
      const sale = await registerSale({
        items: itemsSnapshot.map((item) => ({
          productId: item.product.productId,
          quantity: item.quantity,
          unitPrice: item.product.price,
        })),
      })
      dispatch({ type: 'CLEAR_CART' })
      setTicket({ sale, items: itemsSnapshot, payment })
    } catch {
      setError('No se pudo registrar la venta. Intente de nuevo.')
    } finally {
      setIsSalePending(false)
    }
  }, [dispatch, state.items])

  const closeTicket = useCallback(() => {
    setTicket(null)
    focusSearch()
  }, [focusSearch])

  useKeyboardShortcuts({
    canConfirm: state.items.length > 0,
    isSalePending,
    isResultListOpen: resultListOpen,
    onFocusSearch: focusSearch,
    onClearCart: clearCart,
    onConfirmSale: openPayment,
    onToggleProductRegistration: () => setRegisterOpen((open) => !open),
    onToggleSalesHistory: () => setHistoryOpen((open) => !open),
    onCloseResultList: () => setCloseResultsSignal((v) => v + 1),
  })

  return (
    <div className={styles.app}>
      <ConnectivityBanner connected={connected} />
      <LoadingIndicator active={loading} />
      <Header />
      {message && <p className={styles.message} role="status">{message}</p>}
      {error && <p className={styles.errorMessage} role="alert">{error}</p>}
      <main className={styles.main}>
        <section className={styles.searchZone} aria-label="Zona de búsqueda">
          <SearchPanel
            onProductSelected={handleAddProduct}
            searchInputRef={searchInputRef}
            quantityRef={quantityRef}
            addButtonRef={addButtonRef}
            onResultListOpenChange={setResultListOpen}
            onSearchPendingChange={handleSearchPendingChange}
            closeResultsSignal={closeResultsSignal}
          />
        </section>
        <section className={styles.cartZone} aria-label="Zona de carrito">
          <CartPanel />
        </section>
      </main>
      <TotalsPanel
        total={state.total}
        cartEmpty={state.items.length === 0}
        isSubmitting={isSalePending}
        onConfirm={openPayment}
      />
      <HelpBar />
      <RegisterProductModal open={registerOpen} onClose={() => setRegisterOpen(false)} />
      {historyOpen && <SalesHistory onClose={() => setHistoryOpen(false)} />}
      {paymentOpen && (
        <PaymentModal
          total={state.total}
          onConfirm={handlePaymentConfirm}
          onCancel={() => setPaymentOpen(false)}
        />
      )}
      {ticket && (
        <TicketModal
          sale={ticket.sale}
          items={ticket.items}
          payment={ticket.payment}
          onClose={closeTicket}
        />
      )}
    </div>
  )
}

function App() {
  return (
    <CartProvider>
      <AppContent />
    </CartProvider>
  )
}

export default App
