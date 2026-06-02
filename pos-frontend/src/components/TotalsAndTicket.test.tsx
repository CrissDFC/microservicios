import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConfirmButton } from './TotalsPanel'
import { TicketModal } from './TicketModal'
import type { CartItem, SaleResponse } from '../types'

const item: CartItem = {
  product: { productId: 'p-1', name: 'Mouse', price: 12.5, stock: 10 },
  quantity: 2,
  subtotal: 25,
}

const sale: SaleResponse = {
  saleId: 'sale-1',
  createdAt: '2026-05-27T15:00:00Z',
  totalPrice: 25,
  detail: {
    createdAt: '2026-05-27T15:00:00Z',
    totalPrice: 25,
    items: [{ productId: 'p-1', quantity: 2, unitPrice: 12.5, subtotal: 25 }],
  },
}

const secondItem: CartItem = {
  product: { productId: 'p-2', name: 'Keyboard', price: 20, stock: 5 },
  quantity: 1,
  subtotal: 20,
}

const multiItemSale: SaleResponse = {
  saleId: 'sale-2',
  createdAt: '2026-05-27T15:10:00Z',
  totalPrice: 45,
  detail: {
    createdAt: '2026-05-27T15:10:00Z',
    totalPrice: 45,
    items: [
      { productId: 'p-1', quantity: 2, unitPrice: 12.5, subtotal: 25 },
      { productId: 'p-2', quantity: 1, unitPrice: 20, subtotal: 20 },
    ],
  },
}

describe('ConfirmButton', () => {
  it('is disabled when cart is empty or sale is in progress', () => {
    const { rerender } = render(<ConfirmButton disabled={true} isSubmitting={false} onConfirm={vi.fn()} />)
    expect(screen.getByRole('button', { name: /confirmar venta/i })).toBeDisabled()

    rerender(<ConfirmButton disabled={false} isSubmitting={true} onConfirm={vi.fn()} />)
    expect(screen.getByRole('button', { name: /confirmando/i })).toBeDisabled()
  })
})

describe('TicketModal', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('keeps close disabled for the first 3 seconds and then allows close', async () => {
    const onClose = vi.fn()
    render(<TicketModal sale={sale} items={[item]} onClose={onClose} />)

    const close = screen.getByRole('button', { name: /cerrar/i })
    expect(close).toBeDisabled()
    expect(screen.getByText('sale-1')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(3000)
    })
    fireEvent.click(close)

    expect(onClose).toHaveBeenCalled()
  })

  it('shows the sale id, item names, quantities, subtotals, and total', () => {
    render(<TicketModal sale={multiItemSale} items={[item, secondItem]} onClose={vi.fn()} />)

    expect(screen.getByText('sale-2')).toBeInTheDocument()
    expect(screen.getByText('Mouse')).toBeInTheDocument()
    expect(screen.getByText('Keyboard')).toBeInTheDocument()
    expect(screen.getByText('x2')).toBeInTheDocument()
    expect(screen.getByText('x1')).toBeInTheDocument()
    expect(screen.getByText('$25.00')).toBeInTheDocument()
    expect(screen.getAllByText('$20.00')).toHaveLength(1)
    expect(screen.getByText('$45.00')).toBeInTheDocument()
  })
})
