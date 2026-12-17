import { useEffect, type RefObject } from 'react'

export function useLandingMotion(landing: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const root = landing.current
    if (!root || !('IntersectionObserver' in window)) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sections = root.querySelectorAll<HTMLElement>('[data-scroll-section]')
    let requested = false
    let disposed = false
    let revert: (() => void) | undefined

    const observer = new IntersectionObserver((entries) => {
      if (requested || disposed || reducedMotion.matches || !entries.some((entry) => entry.isIntersecting)) return
      requested = true
      observer.disconnect()
      void import('./landing-motion').then(({ animateLanding }) => {
        if (!disposed) revert = animateLanding(root)
      }).catch(() => {
        // The default markup is fully visible while the animation chunk is unavailable.
      })
    }, { rootMargin: '160px 0px' })

    function observeSections() {
      observer.disconnect()
      if (!requested && !reducedMotion.matches) sections.forEach((section) => observer.observe(section))
    }

    observeSections()
    reducedMotion.addEventListener('change', observeSections)
    return () => {
      disposed = true
      observer.disconnect()
      reducedMotion.removeEventListener('change', observeSections)
      revert?.()
    }
  }, [landing])
}
