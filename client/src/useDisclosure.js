import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'

export function useDisclosure() {
  const { key } = useLocation()
  const [open, setOpen] = useState(false)
  const container = useRef(null)
  const trigger = useRef(null)
  const close = () => setOpen(false)
  const dismiss = () => {
    close()
    trigger.current?.focus({ preventScroll: true })
  }
  useEffect(() => {
    setOpen(false)
  }, [key])
  useEffect(() => {
    if (!open) return
    function outside(event) {
      if (!container.current?.contains(event.target)) setOpen(false)
    }
    function escape(event) {
      if (event.key === 'Escape') dismiss()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return { open, setOpen, trigger, container, close, dismiss }
}
