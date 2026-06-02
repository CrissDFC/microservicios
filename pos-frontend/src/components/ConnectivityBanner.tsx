import styles from './Pos.module.css'

interface ConnectivityBannerProps {
  connected: boolean
}

export function ConnectivityBanner({ connected }: ConnectivityBannerProps) {
  if (connected) return null

  return (
    <div className={styles.banner} role="alert">
      No se puede conectar con el servidor.
    </div>
  )
}

interface LoadingIndicatorProps {
  active: boolean
}

export function LoadingIndicator({ active }: LoadingIndicatorProps) {
  if (!active) return null
  return <div className={styles.loadingBar} aria-label="Cargando" />
}
