import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CartRow } from './CartRow'
import type { CartItem } from '../types'

const item: CartItem = {
  product: {
    productId: 'p-1',
    name: 'Mouse',
    price: 12.5,
    stock: 10,
  },
  quantity: 2,
  subtotal: 25,
}

describe('CartRow', () => {
  it('removes the item immediately when Delete is pressed on the row', async () => {
    const onRemove = vi.fn()
    const user = userEvent.setup()

    render(<CartRow item={item} onUpdateQuantity={vi.fn()} onRemove={onRemove} />)

    const row = screen.getByRole('row', { name: /Mouse/ })
    row.focus()
    await user.keyboard('{Delete}')

    expect(onRemove).toHaveBeenCalledWith('p-1')
  })

  it('shows a validation error and keeps the quantity when edit is invalid', async () => {
    const onUpdateQuantity = vi.fn()
    const user = userEvent.setup()

    render(<CartRow item={item} onUpdateQuantity={onUpdateQuantity} onRemove={vi.fn()} />)

    const quantity = screen.getByLabelText('Cantidad de Mouse')
    await user.clear(quantity)
    await user.type(quantity, '0{Enter}')

    expect(onUpdateQuantity).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('La cantidad debe ser un número entero entre 1 y 9999')
  })

  it('commits a valid inline quantity edit', async () => {
    const onUpdateQuantity = vi.fn()
    const user = userEvent.setup()

    render(<CartRow item={item} onUpdateQuantity={onUpdateQuantity} onRemove={vi.fn()} />)

    const quantity = screen.getByLabelText('Cantidad de Mouse')
    await user.clear(quantity)
    await user.type(quantity, '3{Enter}')

    expect(onUpdateQuantity).toHaveBeenCalledWith('p-1', 3)
  })
})
