import fc from 'fast-check'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Product, SaleItem, SaleResponse } from '../types'

const axiosMocks = vi.hoisted(() => {
  const get = vi.fn()
  const post = vi.fn()
  const requestUse = vi.fn()
  const responseUse = vi.fn()
  const client = {
    get,
    post,
    interceptors: {
      request: { use: requestUse },
      response: { use: responseUse },
    },
  }
  const create = vi.fn(() => client)

  return { client, create, get, post, requestUse, responseUse }
})

vi.mock('axios', () => ({
  default: {
    create: axiosMocks.create,
  },
}))

async function loadApiService() {
  vi.resetModules()
  axiosMocks.get.mockReset()
  axiosMocks.post.mockReset()
  axiosMocks.requestUse.mockReset()
  axiosMocks.responseUse.mockReset()
  axiosMocks.create.mockClear()
  return import('./api')
}

const product: Product = {
  productId: 'p-1',
  name: 'Mouse',
  price: 12.5,
  stock: 10,
}

const saleResponse: SaleResponse = {
  saleId: 'sale-1',
  createdAt: '2026-05-27T15:00:00Z',
  totalPrice: 25,
  detail: {
    createdAt: '2026-05-27T15:00:00Z',
    totalPrice: 25,
    items: [{ productId: 'p-1', quantity: 2, unitPrice: 12.5, subtotal: 25 }],
  },
}

const productIdArb = fc.stringOf(fc.constantFrom(...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-'), {
  minLength: 1,
  maxLength: 16,
})

const saleItemArb: fc.Arbitrary<SaleItem> = fc.record({
  productId: productIdArb,
  quantity: fc.integer({ min: 1, max: 9999 }),
  unitPrice: fc.integer({ min: 1, max: 999_999 }).map((cents) => Number((cents / 100).toFixed(2))),
})

describe('ApiService', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  it('configures Axios with a 10 second timeout', async () => {
    await loadApiService()

    expect(axiosMocks.create).toHaveBeenCalledWith(expect.objectContaining({
      timeout: 10_000,
      headers: { 'Content-Type': 'application/json' },
    }))
  })

  it('searchProducts calls GET /products/search with the q parameter', async () => {
    const { searchProducts } = await loadApiService()
    axiosMocks.get.mockResolvedValueOnce({ data: [product] })

    await expect(searchProducts('mouse')).resolves.toEqual([product])

    expect(axiosMocks.get).toHaveBeenCalledWith('/products/search', { params: { q: 'mouse' } })
  })

  it('probeConnectivity returns false when the startup request fails', async () => {
    const { probeConnectivity } = await loadApiService()
    axiosMocks.get.mockRejectedValueOnce(new Error('offline'))

    await expect(probeConnectivity()).resolves.toBe(false)

    expect(axiosMocks.get).toHaveBeenCalledWith('/products/search', { params: { q: '_' } })
  })

  it('notifies disconnected listeners when the response interceptor receives a network error', async () => {
    const { onConnectivityChange } = await loadApiService()
    const listener = vi.fn()
    onConnectivityChange(listener)
    const rejectHandler = axiosMocks.responseUse.mock.calls[0][1]
    const error = new Error('timeout')

    await expect(rejectHandler(error)).rejects.toBe(error)

    expect(listener).toHaveBeenCalledWith(false)
  })

  it('sends exactly one POST /sales with the complete cart payload', async () => {
    const { registerSale } = await loadApiService()

    // Feature: pos-frontend, Property 20: Single POST /sales with full cart
    await fc.assert(
      fc.asyncProperty(fc.array(saleItemArb, { minLength: 1, maxLength: 20 }), async (items) => {
        axiosMocks.post.mockClear()
        axiosMocks.post.mockResolvedValueOnce({ data: saleResponse })

        await expect(registerSale({ items })).resolves.toBe(saleResponse)

        expect(axiosMocks.post).toHaveBeenCalledTimes(1)
        expect(axiosMocks.post).toHaveBeenCalledWith('/sales', { items })
      }),
      { numRuns: 50 }
    )
  })
})
