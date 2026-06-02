import axios, { AxiosInstance } from 'axios'
import type { Product, RegisterProductRequest, SaleRequest, SaleResponse } from '../types/index'

// ---------------------------------------------------------------------------
// Connectivity state (used by ConnectivityBanner)
// ---------------------------------------------------------------------------

let _isConnected = true
const _connectivityListeners: Array<(connected: boolean) => void> = []

export function onConnectivityChange(cb: (connected: boolean) => void): () => void {
  _connectivityListeners.push(cb)
  return () => {
    const idx = _connectivityListeners.indexOf(cb)
    if (idx !== -1) _connectivityListeners.splice(idx, 1)
  }
}

function setConnected(value: boolean) {
  if (_isConnected !== value) {
    _isConnected = value
    _connectivityListeners.forEach((cb) => cb(value))
  }
}

export function getConnectivityStatus(): boolean {
  return _isConnected
}

// ---------------------------------------------------------------------------
// Loading state (used by spinner)
// ---------------------------------------------------------------------------

let _activeRequests = 0
const _loadingListeners: Array<(loading: boolean) => void> = []

export function onLoadingChange(cb: (loading: boolean) => void): () => void {
  _loadingListeners.push(cb)
  return () => {
    const idx = _loadingListeners.indexOf(cb)
    if (idx !== -1) _loadingListeners.splice(idx, 1)
  }
}

function setLoading(active: boolean) {
  if (active) {
    _activeRequests++
    if (_activeRequests === 1) _loadingListeners.forEach((cb) => cb(true))
  } else {
    _activeRequests = Math.max(0, _activeRequests - 1)
    if (_activeRequests === 0) _loadingListeners.forEach((cb) => cb(false))
  }
}

// ---------------------------------------------------------------------------
// Axios instance
// ---------------------------------------------------------------------------

const BASE_URL = import.meta.env.VITE_API_BASE_URL

if (!BASE_URL) {
  console.error(
    '[ApiService] VITE_API_BASE_URL is not set. ' +
      'Set it to the API Gateway base URL before building for production.'
  )
}

const client: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 10_000, // 10 seconds — Requirement 7.3
  headers: { 'Content-Type': 'application/json' },
})

// Request interceptor — track loading state
client.interceptors.request.use((config) => {
  setLoading(true)
  return config
})

// Response interceptor — track loading + connectivity
client.interceptors.response.use(
  (response) => {
    setLoading(false)
    setConnected(true)
    return response
  },
  (error) => {
    setLoading(false)
    // Network error or timeout → mark as disconnected
    if (!error.response) {
      setConnected(false)
    } else {
      setConnected(true)
    }
    return Promise.reject(error)
  }
)

// ---------------------------------------------------------------------------
// API functions
// ---------------------------------------------------------------------------

/**
 * Searches for products by code or name fragment.
 * Calls GET /products/search?q={term}
 * Returns up to 20 products sorted alphabetically by name.
 *
 * Validates: Requirement 1.1
 */
export async function searchProducts(q: string): Promise<Product[]> {
  const response = await client.get<Product[]>('/products/search', { params: { q } })
  return response.data
}

/**
 * Registers a new product.
 * Calls POST /products
 *
 * Validates: Requirement 8.3
 */
export async function registerProduct(req: RegisterProductRequest): Promise<Product> {
  const response = await client.post<Product>('/products', req)
  return response.data
}

/**
 * Registers a complete sale (full cart in a single request).
 * Calls POST /sales
 *
 * Validates: Requirement 9.8
 */
export async function registerSale(req: SaleRequest): Promise<SaleResponse> {
  const response = await client.post<SaleResponse>('/sales', req)
  return response.data
}

/**
 * Lightweight connectivity probe — sends a minimal search request to check
 * if the API Gateway is reachable.
 *
 * Validates: Requirement 7.1
 */
export async function probeConnectivity(): Promise<boolean> {
  try {
    await client.get('/products/search', { params: { q: '_' } })
    return true
  } catch {
    return false
  }
}

/**
 * Retrieves the sales history.
 * Calls GET /sales
 * Returns a list of sales ordered by date descending.
 */
export async function getSales(): Promise<SaleResponse[]> {
  const response = await client.get<SaleResponse[]>('/sales')
  return response.data
}
