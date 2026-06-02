import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { useKeyboardShortcuts } from './useKeyboardShortcuts'

function Harness({
  canConfirm = true,
  isSalePending = false,
  isResultListOpen = false,
  onFocusSearch = vi.fn(),
  onClearCart = vi.fn(),
  onConfirmSale = vi.fn(),
  onToggleProductRegistration = vi.fn(),
  onCloseResultList = vi.fn(),
}) {
  useKeyboardShortcuts({
    canConfirm,
    isSalePending,
    isResultListOpen,
    onFocusSearch,
    onClearCart,
    onConfirmSale,
    onToggleProductRegistration,
    onCloseResultList,
  })

  return <input aria-label="Campo activo" defaultValue="texto" />
}

describe('useKeyboardShortcuts', () => {
  it('handles F2, F4, F8, and F12 commands', async () => {
    const handlers = {
      onFocusSearch: vi.fn(),
      onClearCart: vi.fn(),
      onConfirmSale: vi.fn(),
      onToggleProductRegistration: vi.fn(),
      onCloseResultList: vi.fn(),
    }
    const user = userEvent.setup()

    render(<Harness {...handlers} />)

    await user.keyboard('{F2}{F4}{F8}{F12}')

    expect(handlers.onFocusSearch).toHaveBeenCalledTimes(2)
    expect(handlers.onToggleProductRegistration).toHaveBeenCalledTimes(1)
    expect(handlers.onClearCart).toHaveBeenCalledTimes(1)
    expect(handlers.onConfirmSale).toHaveBeenCalledTimes(1)
  })

  it('does not confirm when the cart is empty or the sale is pending', async () => {
    const onConfirmSale = vi.fn()
    const user = userEvent.setup()
    const { rerender } = render(<Harness canConfirm={false} onConfirmSale={onConfirmSale} />)

    await user.keyboard('{F12}')
    expect(onConfirmSale).not.toHaveBeenCalled()

    rerender(<Harness canConfirm={true} isSalePending={true} onConfirmSale={onConfirmSale} />)
    await user.keyboard('{F12}')
    expect(onConfirmSale).not.toHaveBeenCalled()
  })

  it('closes the result list on Escape before clearing the focused field', async () => {
    const onCloseResultList = vi.fn()
    const user = userEvent.setup()

    render(<Harness isResultListOpen={true} onCloseResultList={onCloseResultList} />)

    const input = screen.getByLabelText('Campo activo')
    input.focus()
    await user.keyboard('{Escape}')

    expect(onCloseResultList).toHaveBeenCalledTimes(1)
    expect(input).toHaveValue('texto')
  })

  it('clears the focused field on Escape when no result list is open', async () => {
    const user = userEvent.setup()

    render(<Harness isResultListOpen={false} />)

    const input = screen.getByLabelText('Campo activo')
    input.focus()
    await user.keyboard('{Escape}')

    expect(input).toHaveValue('')
  })
})
