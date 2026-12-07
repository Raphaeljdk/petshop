'use client'
import { useEffect, useRef } from 'react'
function constrainedDevice() {
  const device = navigator as Navigator & {
    deviceMemory?: number
    connection?: { saveData?: boolean }
  }
  return Boolean(
    device.connection?.saveData ||
    (device.deviceMemory && device.deviceMemory <= 2) ||
    (device.hardwareConcurrency && device.hardwareConcurrency <= 2),
  )
}
export function useStoreEntrances(paused: boolean) {
  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    if (paused || constrainedDevice() || !('IntersectionObserver' in window)) return
    const seen = new WeakSet<Element>(),
      running = new Map<Element, Animation>()
    const stop = () => {
      for (const a of running.values()) a.cancel()
      running.clear()
    }
    const o = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const el = e.target
          if (!e.isIntersecting) {
            running.get(el)?.cancel()
            running.delete(el)
            continue
          }
          if (reduce.matches || document.hidden || seen.has(el)) continue
          seen.add(el)
          const a = el.animate(
            [
              { transform: 'translateY(7px)', opacity: 0.94 },
              { transform: 'none', opacity: 1 },
            ],
            { duration: 280, easing: 'ease-out' },
          )
          running.set(el, a)
          a.onfinish = () => running.delete(el)
        }
      },
      { threshold: 0.03 },
    )
    for (const el of document.querySelectorAll('.mp-body > section')) o.observe(el)
    reduce.addEventListener('change', stop)
    document.addEventListener('visibilitychange', stop)
    return () => {
      o.disconnect()
      stop()
      reduce.removeEventListener('change', stop)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [paused])
}
/** Static by default. Visibility, user preference and constrained devices gate every animation. */
export function useStoreMotion<T extends HTMLElement>(paused: boolean, onActiveChange?: (active: boolean) => void) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    const constrained = constrainedDevice()
    let visible = false
    const sync = () => {
      const active = !paused && !reduce.matches && !constrained && visible && !document.hidden
      el.dataset.motion = String(active)
      onActiveChange?.(active)
      el.dataset.static = String(constrained || reduce.matches)
    }
    const observer =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting
            sync()
          })
        : null
    observer?.observe(el)
    reduce.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    sync()
    return () => {
      observer?.disconnect()
      reduce.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [paused, onActiveChange])
  return ref
}
