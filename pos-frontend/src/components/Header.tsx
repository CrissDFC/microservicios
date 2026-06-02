import { useEffect, useState } from 'react'
import styles from './Pos.module.css'

export function Header() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <header className={styles.header}>
      <h1 className={styles.brand}>Mini Market POS</h1>
      <time className={styles.clock} dateTime={now.toISOString()}>
        {now.toLocaleString()}
      </time>
    </header>
  )
}
