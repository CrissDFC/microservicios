export function validateProductName(name: string): string | null {
  if (name.trim().length === 0) {
    return 'El nombre es requerido'
  }
  return null
}

export function validateProductPrice(price: unknown): string | null {
  const error = 'El precio debe ser un número positivo con máximo 2 decimales'
  const value = String(price).trim()
  if (value.length === 0) {
    return error
  }
  if (!/^\d+(\.\d{1,2})?$/.test(value)) {
    return error
  }

  const numeric = Number(value)
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return error
  }
  return null
}

export function validateProductStock(stock: unknown): string | null {
  const error = 'El stock debe ser un número entero no negativo'
  const value = String(stock).trim()
  if (value.length === 0 || !/^\d+$/.test(value)) {
    return error
  }

  const numeric = Number(value)
  if (!Number.isSafeInteger(numeric) || numeric < 0) {
    return error
  }
  return null
}
