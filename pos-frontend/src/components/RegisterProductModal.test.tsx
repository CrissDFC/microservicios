import fc from 'fast-check'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RegisterProductModal } from './RegisterProductModal'
import { registerProduct } from '../services/api'

vi.mock('../services/api', () => ({
  registerProduct: vi.fn(),
}))

describe('RegisterProductModal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('submits valid generated product forms with the expected payload', async () => {
    const nameArb = fc.stringOf(fc.constantFrom(...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'), {
      minLength: 1,
      maxLength: 12,
    })

    // Feature: pos-frontend, Property 13: Valid registration submits correct payload
    await fc.assert(
      fc.asyncProperty(
        nameArb,
        fc.integer({ min: 1, max: 999_999 }),
        fc.integer({ min: 0, max: 9999 }),
        async (name, priceCents, stock) => {
          cleanup()
          vi.clearAllMocks()
          const price = Number((priceCents / 100).toFixed(2))
          vi.mocked(registerProduct).mockResolvedValueOnce({
            productId: 'p-1',
            name,
            price,
            stock,
          })
          const user = userEvent.setup()

          render(<RegisterProductModal open={true} onClose={vi.fn()} />)

          await user.type(screen.getByLabelText('Nombre'), name)
          await user.type(screen.getByLabelText('Precio'), price.toFixed(2))
          await user.type(screen.getByLabelText('Stock'), String(stock))
          await user.click(screen.getByRole('button', { name: /^registrar$/i }))

          await waitFor(() => expect(registerProduct).toHaveBeenCalledWith({ name, price, stock }))
          expect(registerProduct).toHaveBeenCalledTimes(1)
        }
      ),
      { numRuns: 20 }
    )
  })

  it('submits valid product data and clears fields on success', async () => {
    vi.mocked(registerProduct).mockResolvedValueOnce({
      productId: 'p-1',
      name: 'Mouse',
      price: 12.5,
      stock: 5,
    })
    const user = userEvent.setup()

    render(<RegisterProductModal open={true} onClose={vi.fn()} />)

    await user.type(screen.getByLabelText('Nombre'), 'Mouse')
    await user.type(screen.getByLabelText('Precio'), '12.50')
    await user.type(screen.getByLabelText('Stock'), '5')
    await user.click(screen.getByRole('button', { name: /registrar/i }))

    await waitFor(() => expect(registerProduct).toHaveBeenCalledWith({ name: 'Mouse', price: 12.5, stock: 5 }))
    expect(screen.getByText(/producto registrado/i)).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre')).toHaveValue('')
  })

  it('rejects an empty name without calling the API', async () => {
    const user = userEvent.setup()

    render(<RegisterProductModal open={true} onClose={vi.fn()} />)

    await user.type(screen.getByLabelText('Precio'), '12.50')
    await user.type(screen.getByLabelText('Stock'), '5')
    await user.click(screen.getByRole('button', { name: /registrar/i }))

    expect(registerProduct).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('El nombre es requerido')
  })

  it('shows backend validation errors and keeps entered fields', async () => {
    vi.mocked(registerProduct).mockRejectedValueOnce({
      response: { data: { error: 'name must be unique' } },
    })
    const user = userEvent.setup()

    render(<RegisterProductModal open={true} onClose={vi.fn()} />)

    await user.type(screen.getByLabelText('Nombre'), 'Mouse')
    await user.type(screen.getByLabelText('Precio'), '12.50')
    await user.type(screen.getByLabelText('Stock'), '5')
    await user.click(screen.getByRole('button', { name: /^registrar$/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('name must be unique')
    expect(screen.getByLabelText('Nombre')).toHaveValue('Mouse')
    expect(screen.getByLabelText('Precio')).toHaveValue('12.50')
    expect(screen.getByLabelText('Stock')).toHaveValue('5')
  })

  it('shows a network error and keeps entered fields', async () => {
    vi.mocked(registerProduct).mockRejectedValueOnce(new Error('offline'))
    const user = userEvent.setup()

    render(<RegisterProductModal open={true} onClose={vi.fn()} />)

    await user.type(screen.getByLabelText('Nombre'), 'Mouse')
    await user.type(screen.getByLabelText('Precio'), '12.50')
    await user.type(screen.getByLabelText('Stock'), '5')
    await user.click(screen.getByRole('button', { name: /^registrar$/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo registrar el producto')
    expect(screen.getByLabelText('Nombre')).toHaveValue('Mouse')
    expect(screen.getByLabelText('Precio')).toHaveValue('12.50')
    expect(screen.getByLabelText('Stock')).toHaveValue('5')
  })

  it('rejects invalid prices without calling the API', async () => {
    const user = userEvent.setup()

    render(<RegisterProductModal open={true} onClose={vi.fn()} />)

    await user.type(screen.getByLabelText('Nombre'), 'Mouse')
    await user.type(screen.getByLabelText('Precio'), '12.345')
    await user.type(screen.getByLabelText('Stock'), '5')
    await user.click(screen.getByRole('button', { name: /^registrar$/i }))

    expect(registerProduct).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('El precio debe ser un número positivo con máximo 2 decimales')
  })

  it('rejects invalid stock values without calling the API', async () => {
    const user = userEvent.setup()

    render(<RegisterProductModal open={true} onClose={vi.fn()} />)

    await user.type(screen.getByLabelText('Nombre'), 'Mouse')
    await user.type(screen.getByLabelText('Precio'), '12.50')
    await user.type(screen.getByLabelText('Stock'), '1.5')
    await user.click(screen.getByRole('button', { name: /^registrar$/i }))

    expect(registerProduct).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('El stock debe ser un número entero no negativo')
  })

  it('closes the modal when Escape is pressed', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()

    render(<RegisterProductModal open={true} onClose={onClose} />)

    await user.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
