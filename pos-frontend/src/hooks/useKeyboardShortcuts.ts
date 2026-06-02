import { useEffect } from 'react'

interface UseKeyboardShortcutsArgs {
  canConfirm: boolean
  isSalePending: boolean
  isResultListOpen: boolean
  onFocusSearch: () => void
  onClearCart: () => void
  onConfirmSale: () => void
  onToggleProductRegistration: () => void
  onToggleSalesHistory: () => void
  onCloseResultList: () => void
}

export function useKeyboardShortcuts({
  canConfirm,
  isSalePending,
  isResultListOpen,
  onFocusSearch,
  onClearCart,
  onConfirmSale,
  onToggleProductRegistration,
  onToggleSalesHistory,
  onCloseResultList,
}: UseKeyboardShortcutsArgs) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'F2') {
        event.preventDefault()
        onFocusSearch()
        return
      }
      if (event.key === 'F3') {
        event.preventDefault()
        onToggleSalesHistory()
        return
      }
      if (event.key === 'F4') {
        event.preventDefault()
        onToggleProductRegistration()
        return
      }
      if (event.key === 'F8') {
        event.preventDefault()
        onClearCart()
        onFocusSearch()
        return
      }
      if (event.key === 'F12') {
        event.preventDefault()
        if (canConfirm && !isSalePending) {
          onConfirmSale()
        }
        return
      }
      if (event.key === 'Escape') {
        if (isResultListOpen) {
          event.preventDefault()
          onCloseResultList()
          return
        }
        const active = document.activeElement
        if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
          active.value = ''
          active.dispatchEvent(new Event('input', { bubbles: true }))
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    canConfirm,
    isSalePending,
    isResultListOpen,
    onFocusSearch,
    onClearCart,
    onConfirmSale,
    onToggleProductRegistration,
    onToggleSalesHistory,
    onCloseResultList,
  ])
}
