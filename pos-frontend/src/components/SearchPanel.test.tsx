import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SearchPanel } from './SearchPanel'
import { searchProducts } from '../services/api'

vi.mock('../services/api', () => ({
  searchProducts: vi.fn(),
}))

const product = {
  productId: 'prod-1',
  name: 'Teclado',
  price: 19.99,
  stock: 10,
}

const secondProduct = {
  productId: 'prod-2',
  name: 'Mouse',
  price: 12.5,
  stock: 8,
}

describe('SearchPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('auto-selects a single result and moves focus to the quantity field', async () => {
    vi.mocked(searchProducts).mockResolvedValueOnce([product])
    const user = userEvent.setup()

    render(<SearchPanel onProductSelected={vi.fn()} />)

    await user.type(screen.getByLabelText('Buscar producto'), 'teclado{Enter}')

    const quantity = await screen.findByLabelText('Cantidad')
    expect(screen.getByText('Teclado')).toBeInTheDocument()
    await waitFor(() => expect(quantity).toHaveFocus())
  })

  it('shows a result list when search returns multiple products', async () => {
    vi.mocked(searchProducts).mockResolvedValueOnce([product, secondProduct])
    const user = userEvent.setup()

    render(<SearchPanel onProductSelected={vi.fn()} />)

    await user.type(screen.getByLabelText('Buscar producto'), 't{Enter}')

    expect(await screen.findByRole('listbox', { name: 'Resultados de búsqueda' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Teclado/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Mouse/ })).toBeInTheDocument()
  })

  it('shows a no-results message when search returns an empty list', async () => {
    vi.mocked(searchProducts).mockResolvedValueOnce([])
    const user = userEvent.setup()

    render(<SearchPanel onProductSelected={vi.fn()} />)

    await user.type(screen.getByLabelText('Buscar producto'), 'inexistente{Enter}')

    expect(await screen.findByRole('status')).toHaveTextContent('No se encontraron productos')
  })

  it('shows an error banner when search fails', async () => {
    vi.mocked(searchProducts).mockRejectedValueOnce(new Error('network'))
    const user = userEvent.setup()

    render(<SearchPanel onProductSelected={vi.fn()} />)

    await user.type(screen.getByLabelText('Buscar producto'), 'teclado{Enter}')

    expect(await screen.findByRole('alert')).toHaveTextContent('Error al buscar productos. Intente de nuevo.')
  })

  it('rejects empty search terms without calling the API', async () => {
    const user = userEvent.setup()

    render(<SearchPanel onProductSelected={vi.fn()} />)

    await user.type(screen.getByLabelText('Buscar producto'), '   {Enter}')

    expect(searchProducts).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Ingrese un término de búsqueda')
  })

  it('does not add a product when quantity is decimal', async () => {
    vi.mocked(searchProducts).mockResolvedValueOnce([product])
    const onProductSelected = vi.fn()
    const user = userEvent.setup()

    render(<SearchPanel onProductSelected={onProductSelected} />)

    await user.type(screen.getByLabelText('Buscar producto'), 'teclado{Enter}')
    await waitFor(() => expect(screen.getByText('Teclado')).toBeInTheDocument())

    const quantity = screen.getByLabelText('Cantidad')
    await user.clear(quantity)
    await user.type(quantity, '1.5{Enter}')

    expect(onProductSelected).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('La cantidad debe ser un número entero entre 1 y 9999')
  })
})
