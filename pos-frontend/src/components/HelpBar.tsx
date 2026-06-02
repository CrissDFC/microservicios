import styles from './Pos.module.css'

export function HelpBar() {
  const shortcuts = [
    ['F2', 'Buscar'],
    ['F3', 'Historial'],
    ['F4', 'Nuevo producto'],
    ['F8', 'Limpiar carrito'],
    ['F12', 'Confirmar venta'],
    ['↑↓', 'Navegar carrito'],
    ['Del', 'Eliminar ítem'],
    ['Esc', 'Cerrar/Cancelar'],
  ]

  return (
    <footer className={styles.helpBar} aria-label="Atajos de teclado">
      {shortcuts.map(([key, label]) => (
        <span key={key}>
          <span className={styles.shortcutKey}>{key}</span>
          {label}
        </span>
      ))}
    </footer>
  )
}
