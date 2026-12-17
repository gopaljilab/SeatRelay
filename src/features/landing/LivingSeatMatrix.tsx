import { useEffect, useImperativeHandle, useRef, useState, type Ref, type RefObject } from 'react'
import type { SeatStage } from './seat-recovery'

export type SeatMatrixHandle = {
  pulse: (stage: SeatStage) => void
}

type Rgb = readonly [number, number, number]
type Ripple = {
  x: number
  y: number
  born: number
  duration: number
  speed: number
  tint: 'indigo' | 'emerald' | 'amber'
  strength: number
}

const reducedMotionQuery = '(prefers-reduced-motion: reduce)'
const darkSchemeQuery = '(prefers-color-scheme: dark)'

const palettes = {
  light: {
    base: [168, 179, 206] as Rgb,
    indigo: [99, 102, 241] as Rgb,
    emerald: [16, 185, 129] as Rgb,
    amber: [245, 158, 11] as Rgb,
  },
  dark: {
    base: [84, 89, 130] as Rgb,
    indigo: [133, 129, 255] as Rgb,
    emerald: [52, 211, 153] as Rgb,
    amber: [251, 191, 36] as Rgb,
  },
}

function isDarkTheme() {
  const theme = document.documentElement.dataset.theme
  if (theme === 'dark') return true
  if (theme === 'light') return false
  return window.matchMedia(darkSchemeQuery).matches
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia(reducedMotionQuery).matches
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = Math.max(0, Math.min(1, t))
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ]
}

const stageRippleConfig: Record<SeatStage, { tint: Ripple['tint']; duration: number; speed: number; strength: number }> = {
  booked: { tint: 'indigo', duration: 2.2, speed: 0.78, strength: 0.85 },
  released: { tint: 'amber', duration: 2.5, speed: 0.84, strength: 1.0 },
  offered: { tint: 'indigo', duration: 2.6, speed: 0.82, strength: 1.0 },
  reassigned: { tint: 'emerald', duration: 2.8, speed: 0.88, strength: 1.0 },
}

export function LivingSeatMatrix({
  heroRef,
  ref,
}: {
  heroRef: RefObject<HTMLElement | null>
  ref?: Ref<SeatMatrixHandle>
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const spawnStageRippleRef = useRef<((stage: SeatStage) => void) | null>(null)
  const [enabled, setEnabled] = useState(() => !prefersReducedMotion())

  useImperativeHandle(ref, () => ({
    pulse(stage: SeatStage) {
      spawnStageRippleRef.current?.(stage)
    },
  }), [])

  useEffect(() => {
    const query = window.matchMedia(reducedMotionQuery)
    function syncMotion() {
      setEnabled(!query.matches)
    }
    syncMotion()
    query.addEventListener('change', syncMotion)
    return () => query.removeEventListener('change', syncMotion)
  }, [])

  useEffect(() => {
    if (!enabled) return
    const hero = heroRef.current
    const canvas = canvasRef.current
    if (!hero || !canvas) return

    const context = canvas.getContext('2d')
    if (!context) return
    const ctx = context

    canvas.dataset.ready = 'true'

    let dark = isDarkTheme()
    let width = 1
    let height = 1
    let visible = true
    let pageVisible = !document.hidden
    let rafId = 0

    const pointer = { x: 0.74, y: 0.5, active: false }
    const ripples: Ripple[] = []
    let cachedOrigin = { x: 0.74, y: 0.5 }

    function pushRipple(ripple: Ripple) {
      ripples.push(ripple)
      if (ripples.length > 6) ripples.shift()
    }

    function demoOrigin() {
      const target = hero?.querySelector<HTMLElement>('#hero-seat-map, #seat-demo')
      if (!hero || !target) return { x: width <= 820 ? 0.5 : 0.74, y: width <= 820 ? 0.75 : 0.5 }
      const heroRect = hero.getBoundingClientRect()
      const targetRect = target.getBoundingClientRect()
      if (heroRect.width <= 0 || heroRect.height <= 0) {
        return { x: width <= 820 ? 0.5 : 0.74, y: width <= 820 ? 0.75 : 0.5 }
      }
      return {
        x: (targetRect.left - heroRect.left + targetRect.width * 0.5) / heroRect.width,
        y: (targetRect.top - heroRect.top + targetRect.height * 0.5) / heroRect.height,
      }
    }

    spawnStageRippleRef.current = (stage: SeatStage) => {
      cachedOrigin = demoOrigin()
      const cfg = stageRippleConfig[stage]
      pushRipple({
        x: cachedOrigin.x,
        y: cachedOrigin.y,
        born: performance.now() * 0.001,
        ...cfg,
      })
    }

    function resize() {
      if (!hero || !canvas) return
      const rect = hero.getBoundingClientRect()
      width = Math.max(1, Math.round(rect.width))
      height = Math.max(1, Math.round(rect.height))
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = width * dpr
      canvas.height = height * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      cachedOrigin = demoOrigin()
    }

    function draw(nowSeconds: number) {
      ctx.clearRect(0, 0, width, height)
      const palette = dark ? palettes.dark : palettes.light
      const step = 19
      const cols = Math.ceil(width / step) + 1
      const rows = Math.ceil(height / step) + 1
      const aspect = width / Math.max(1, height)
      const narrow = width <= 820
      const origin = cachedOrigin

      const centerX = narrow ? width * 0.5 : width * 0.74
      const centerY = narrow ? height * origin.y : height * 0.5
      const radiusX = narrow ? width * 0.68 : width * 0.48
      const radiusY = narrow ? height * 0.32 : height * 0.78

      const ambientCycle = (nowSeconds * 0.22) % 1
      const ambientRadius = 0.22 + ambientCycle * 0.92
      const ambientOriginX = narrow ? origin.x : 0.74
      const ambientOriginY = narrow ? origin.y : 0.5

      // Prune expired ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        if (nowSeconds - ripples[i].born > ripples[i].duration) ripples.splice(i, 1)
      }

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const x = col * step + 9.5
          const y = row * step + 9.5
          const dx = (x - centerX) / radiusX
          const dy = (y - centerY) / radiusY
          const distSq = dx * dx + dy * dy
          if (distSq >= 1) continue
          const nx = x / width
          const ny = y / height
          const leftFade = narrow ? 1 : Math.max(0, Math.min(1, (nx - 0.34) / 0.18))
          const topFade = narrow ? Math.max(0, Math.min(1, (ny - (origin.y - 0.26)) / 0.14)) : 1
          const mask = (1 - distSq) * leftFade * topFade
          if (mask < 0.025) continue

          const ambientDist = Math.hypot((nx - ambientOriginX) * aspect, ny - ambientOriginY)
          const ambientWave = Math.exp(-Math.pow((ambientDist - ambientRadius) / 0.16, 2))
            * Math.sin(ambientCycle * Math.PI) * 0.85

          let hover = 0
          if (pointer.active) {
            const pointerDist = Math.hypot((nx - pointer.x) * aspect, ny - pointer.y)
            hover = Math.exp(-pointerDist * pointerDist * 9) * 0.92
          }

          let rippleEnergy = 0
          let emeraldWeight = ambientWave * 0.38
          let amberWeight = 0

          for (const ripple of ripples) {
            const age = nowSeconds - ripple.born
            if (age < 0) continue
            const progress = age / ripple.duration
            const rippleDist = Math.hypot((nx - ripple.x) * aspect, ny - ripple.y)
            const ringRadius = age * ripple.speed * (narrow ? 0.9 : 1)
            const band = Math.exp(-Math.pow((rippleDist - ringRadius) / 0.15, 2))
              * (1 - progress * 0.88) * ripple.strength
            rippleEnergy += band
            if (ripple.tint === 'emerald') emeraldWeight += band
            if (ripple.tint === 'amber') amberWeight += band * 0.96
          }

          const energy = Math.min(1, ambientWave + hover + rippleEnergy)
          const radius = (1.55 + energy * 2.55) * (0.72 + Math.sqrt(mask) * 0.34)

          let color = mixRgb(palette.base, palette.indigo, Math.min(1, energy * 1.12))
          if (emeraldWeight > 0.01) color = mixRgb(color, palette.emerald, Math.min(0.95, emeraldWeight))
          if (amberWeight > 0.01) color = mixRgb(color, palette.amber, Math.min(0.92, amberWeight))

          const alpha = mask * (dark ? 0.72 : 0.76) + mask * energy * (dark ? 0.28 : 0.24)
          ctx.fillStyle = `rgba(${color[0]},${color[1]},${color[2]},${Math.min(0.98, alpha).toFixed(3)})`
          ctx.beginPath()
          ctx.arc(x, y, radius, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }

    function stopLoop() {
      if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    function startLoop() {
      if (rafId || !visible || !pageVisible) return
      const tick = (nowMs: number) => {
        draw(nowMs * 0.001)
        rafId = requestAnimationFrame(tick)
      }
      rafId = requestAnimationFrame(tick)
    }

    function handlePointerMove(event: PointerEvent) {
      if (!hero || event.pointerType === 'touch') return
      const rect = hero.getBoundingClientRect()
      pointer.x = (event.clientX - rect.left) / Math.max(1, rect.width)
      pointer.y = (event.clientY - rect.top) / Math.max(1, rect.height)
      pointer.active = true
    }

    function handlePointerLeave() {
      pointer.active = false
    }

    function handlePointerDown(event: PointerEvent) {
      if (!hero) return
      if (event.target instanceof Element && event.target.closest('a, button')) return
      const rect = hero.getBoundingClientRect()
      const onCard = event.target instanceof Element && Boolean(event.target.closest('#hero-seat-map'))
      pushRipple({
        x: (event.clientX - rect.left) / Math.max(1, rect.width),
        y: (event.clientY - rect.top) / Math.max(1, rect.height),
        born: performance.now() * 0.001,
        duration: onCard ? 2.6 : 2.3,
        speed: onCard ? 0.8 : 0.68,
        tint: onCard ? 'emerald' : 'indigo',
        strength: onCard ? 0.96 : 0.85,
      })
    }

    function syncTheme() {
      dark = isDarkTheme()
      if (!rafId) draw(performance.now() * 0.001)
    }

    function syncPageVisibility() {
      pageVisible = !document.hidden
      if (pageVisible) startLoop()
      else stopLoop()
    }

    const resizeObserver = new ResizeObserver(() => {
      resize()
      draw(performance.now() * 0.001)
    })
    resizeObserver.observe(hero)

    const intersectionObserver = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting)
      if (visible) startLoop()
      else stopLoop()
    })
    intersectionObserver.observe(hero)

    const themeObserver = new MutationObserver(syncTheme)
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

    const schemeQuery = window.matchMedia(darkSchemeQuery)
    schemeQuery.addEventListener('change', syncTheme)
    document.addEventListener('visibilitychange', syncPageVisibility)
    hero.addEventListener('pointermove', handlePointerMove, { passive: true })
    hero.addEventListener('pointerleave', handlePointerLeave, { passive: true })
    hero.addEventListener('pointerdown', handlePointerDown, { passive: true })

    resize()
    draw(performance.now() * 0.001)
    startLoop()

    return () => {
      spawnStageRippleRef.current = null
      stopLoop()
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
      themeObserver.disconnect()
      schemeQuery.removeEventListener('change', syncTheme)
      document.removeEventListener('visibilitychange', syncPageVisibility)
      hero.removeEventListener('pointermove', handlePointerMove)
      hero.removeEventListener('pointerleave', handlePointerLeave)
      hero.removeEventListener('pointerdown', handlePointerDown)
      delete canvas.dataset.ready
    }
  }, [enabled, heroRef])

  if (!enabled) return null
  return <canvas ref={canvasRef} className="hero-matrix-canvas" aria-hidden="true" />
}
