import { useEffect, useRef, useState, type RefObject } from 'react'

const reducedMotionQuery = '(prefers-reduced-motion: reduce)'
const LENS_STRENGTH = 0.4

const vertexShaderSource = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`

const fragmentShaderSource = `
  precision highp float;
  varying vec2 vUv;
  uniform vec2 uResolution;
  uniform vec2 uMouse;
  uniform float uTime;
  uniform float uLens;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.08 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  vec3 starLayer(vec2 uv, float scale) {
    vec2 gv = fract(uv * scale) - 0.5;
    vec2 id = floor(uv * scale);
    float h = hash21(id);
    if (h < 0.90) return vec3(0.0);
    vec2 jitter = (vec2(hash21(id + 1.3), hash21(id + 7.1)) - 0.5) * 0.6;
    float d = length(gv - jitter);
    float twinkle = 0.72 + 0.28 * sin(uTime * (1.2 + h * 2.0) + h * 50.0);
    float star = smoothstep(0.11, 0.0, d) * twinkle * smoothstep(0.90, 1.0, h);
    vec3 tint = mix(vec3(0.75, 0.80, 1.0), vec3(0.84, 0.98, 0.94), hash21(id + 3.7));
    return tint * star * 1.15;
  }

  void main() {
    float aspect = uResolution.x / max(1.0, uResolution.y);
    vec2 center = vec2(uMouse.x, 1.0 - uMouse.y);
    vec2 p = (vUv - center) * vec2(aspect, 1.0);

    float r = length(p);
    float rs = 0.17;

    // Gravitational lensing deflection at uLens = 0.40
    float defl = uLens * (rs * rs) / max(r * r, 0.008);
    float lensWarp = clamp(defl * 1.12, 0.0, 0.82);
    vec2 starP = p * (1.0 - lensWarp) + center * vec2(aspect, 1.0);

    // Match SeatRelay .final-cta deep indigo tone (#211d42 -> #14112b)
    vec3 bg = mix(vec3(0.082, 0.070, 0.175), vec3(0.129, 0.114, 0.259), smoothstep(1.9, 0.18, r) * 0.72);
    bg += starLayer(starP, 20.0) * 0.58;
    bg += starLayer(starP + 0.37, 36.0) * 0.44;

    // SeatRelay Indigo palette
    vec3 coreCol = vec3(0.94, 0.93, 1.0);
    vec3 midCol  = vec3(0.52, 0.51, 1.0);
    vec3 rimCol  = vec3(0.14, 0.82, 0.60);

    float ca = cos(-0.16), sa = sin(-0.16);
    vec2 tp = vec2(ca * p.x - sa * p.y, sa * p.x + ca * p.y);

    // Equatorial accretion disk
    vec2 dp = vec2(tp.x, tp.y * 4.2);
    float dr = length(dp);
    float ang = atan(dp.y, dp.x);
    float swirl = fbm(vec2(dr * 8.5 - uTime * 0.32, ang * 2.0 + 3.0 / (dr + 0.26) - uTime * 0.5));
    float bands = 0.55 + 0.45 * sin(dr * 34.0 - uTime * 1.3 + swirl * 3.8);
    float diskMask = smoothstep(rs * 1.02, rs * 1.36, dr) * smoothstep(0.84, rs * 1.25, dr);
    float doppler = mix(1.26, 0.64, smoothstep(-0.45, 0.45, tp.x));
    vec3 diskCol = mix(rimCol, midCol, smoothstep(0.76, rs * 1.9, dr));
    diskCol = mix(diskCol, coreCol, smoothstep(rs * 2.0, rs * 1.05, dr) * 0.74);
    vec3 disk = diskCol * diskMask * (0.42 + 0.9 * swirl * bands) * doppler;

    // Gravitationally lensed upper/lower halo arc
    float hr = length(vec2(tp.x * 0.96, tp.y * 1.02));
    float hAng = atan(tp.y, tp.x);
    float hSwirl = fbm(vec2(hr * 10.0 - uTime * 0.26, hAng * 3.0 + uTime * 0.36));
    float hd = (hr - rs * 1.24) / 0.11;
    float arcShape = exp(-(hd * hd)) * smoothstep(0.08, 0.65, abs(tp.y) / max(0.001, hr));
    vec3 halo = mix(midCol, coreCol, smoothstep(0.28, rs * 1.05, hr)) * arcShape * (0.46 + 0.68 * hSwirl) * (0.72 + 0.45 * uLens);

    // Restrained photon ring & inner corona
    float pd = (r - rs * 1.035) / 0.018;
    float photon = exp(-(pd * pd));
    float innerGlow = exp(-max(0.0, r - rs) * 6.5) * 0.36;

    vec3 col = bg + halo * 0.85 + midCol * innerGlow + coreCol * photon * 0.92;
    float shadow = smoothstep(rs * 0.94, rs * 1.02, r);
    col *= shadow;

    float frontMask = smoothstep(-0.02, 0.035, -tp.y);
    col += disk * mix(shadow, 1.0, frontMask) * 0.86;

    // Subtle Einstein ring shimmer
    float ed = (r - rs * (1.75 + uLens * 0.45)) / 0.045;
    float eRing = exp(-(ed * ed)) * 0.10 * uLens;
    col += vec3(0.65, 0.72, 1.0) * eRing;

    // Film tone-mapping
    col = col / (1.0 + col * 0.62);
    col = pow(max(col, vec3(0.0001)), vec3(0.94));

    gl_FragColor = vec4(col, 1.0);
  }
`

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia(reducedMotionQuery).matches
}

function compileShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

export function BlackHoleBackdrop({ hostRef }: { hostRef: RefObject<HTMLElement | null> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [enabled, setEnabled] = useState(() => !prefersReducedMotion())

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
    const host = hostRef.current
    const canvas = canvasRef.current
    if (!host || !canvas) return

    let visible = true
    let pageVisible = !document.hidden
    let rafId = 0
    let contextLost = false
    let cleanupRenderer: (() => void) | undefined

    const target = { x: 0.72, y: 0.52, hovering: false }
    const current = { x: 0.72, y: 0.52 }

    let renderFrame: (timeSeconds: number) => void = () => {}
    let resizeRenderer: () => void = () => {}

    const gl = canvas.getContext('webgl', { antialias: true, powerPreference: 'default' })
      || canvas.getContext('experimental-webgl') as WebGLRenderingContext | null

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, vertexShaderSource)
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource)
      const program = vs && fs ? gl.createProgram() : null

      if (vs && fs && program) {
        gl.attachShader(program, vs)
        gl.attachShader(program, fs)
        gl.linkProgram(program)

        if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
          gl.useProgram(program)
          const buffer = gl.createBuffer()
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
          const aPos = gl.getAttribLocation(program, 'aPos')
          gl.enableVertexAttribArray(aPos)
          gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

          const uResolution = gl.getUniformLocation(program, 'uResolution')
          const uMouse = gl.getUniformLocation(program, 'uMouse')
          const uTime = gl.getUniformLocation(program, 'uTime')
          const uLens = gl.getUniformLocation(program, 'uLens')

          resizeRenderer = () => {
            const rect = host.getBoundingClientRect()
            const dpr = Math.min(window.devicePixelRatio || 1, 2)
            canvas.width = Math.max(1, Math.round(rect.width * dpr))
            canvas.height = Math.max(1, Math.round(rect.height * dpr))
            gl.viewport(0, 0, canvas.width, canvas.height)
            gl.uniform2f(uResolution, canvas.width, canvas.height)
          }

          renderFrame = (timeSeconds) => {
            if (contextLost) return
            gl.uniform2f(uMouse, current.x, current.y)
            gl.uniform1f(uTime, timeSeconds)
            gl.uniform1f(uLens, LENS_STRENGTH)
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
          }

          cleanupRenderer = () => {
            if (buffer) gl.deleteBuffer(buffer)
            gl.deleteProgram(program)
            gl.deleteShader(vs)
            gl.deleteShader(fs)
          }
          canvas.dataset.renderer = 'webgl'
        } else {
          gl.deleteProgram(program)
          gl.deleteShader(vs)
          gl.deleteShader(fs)
        }
      } else {
        if (vs) gl.deleteShader(vs)
        if (fs) gl.deleteShader(fs)
      }
    }

    if (!cleanupRenderer) {
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      let width = 1
      let height = 1
      const stars = Array.from({ length: 90 }, (_, index) => ({
        x: ((index * 73.1) % 100) / 100,
        y: ((index * 41.7) % 100) / 100,
        size: 0.8 + (index % 3) * 0.45,
      }))

      resizeRenderer = () => {
        const rect = host.getBoundingClientRect()
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        width = Math.max(1, Math.round(rect.width))
        height = Math.max(1, Math.round(rect.height))
        canvas.width = width * dpr
        canvas.height = height * dpr
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      }

      renderFrame = (timeSeconds) => {
        ctx.fillStyle = '#211d42'
        ctx.fillRect(0, 0, width, height)
        const cx = current.x * width
        const cy = current.y * height
        const rs = Math.min(width, height) * 0.17

        for (const star of stars) {
          let sx = star.x * width
          let sy = star.y * height
          const dx = sx - cx
          const dy = sy - cy
          const dist = Math.hypot(dx, dy) + 1
          const push = LENS_STRENGTH * (rs * rs * 1.4) / dist
          sx += (dx / dist) * push
          sy += (dy / dist) * push
          ctx.fillStyle = 'rgba(215, 224, 255, 0.58)'
          ctx.fillRect(sx, sy, star.size, star.size)
        }

        const gradient = ctx.createRadialGradient(cx, cy, rs * 0.9, cx, cy, rs * 2.8)
        gradient.addColorStop(0, 'rgba(240, 238, 255, 0.82)')
        gradient.addColorStop(0.24, 'rgba(133, 129, 255, 0.55)')
        gradient.addColorStop(0.62, 'rgba(52, 211, 153, 0.16)')
        gradient.addColorStop(1, 'rgba(33, 29, 66, 0)')

        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(-0.16 + Math.sin(timeSeconds * 0.25) * 0.02)
        ctx.scale(1.8, 0.36)
        ctx.fillStyle = gradient
        ctx.beginPath()
        ctx.arc(0, 0, rs * 2.2, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()

        ctx.fillStyle = '#0d0b1e'
        ctx.beginPath()
        ctx.arc(cx, cy, rs, 0, Math.PI * 2)
        ctx.fill()
      }
      canvas.dataset.renderer = '2d'
    }

    function stopLoop() {
      if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    function startLoop() {
      if (rafId || !visible || !pageVisible || contextLost) return
      const tick = (nowMs: number) => {
        const timeSeconds = nowMs * 0.001
        if (!target.hovering) {
          target.x = 0.72 + Math.cos(timeSeconds * 0.32) * 0.08
          target.y = 0.52 + Math.sin(timeSeconds * 0.26) * 0.09
        }
        current.x += (target.x - current.x) * 0.085
        current.y += (target.y - current.y) * 0.085
        renderFrame(timeSeconds)
        rafId = requestAnimationFrame(tick)
      }
      rafId = requestAnimationFrame(tick)
    }

    function handlePointerMove(event: PointerEvent) {
      if (event.pointerType === 'touch') return
      const rect = host?.getBoundingClientRect()
      if (!rect) return
      target.x = (event.clientX - rect.left) / Math.max(1, rect.width)
      target.y = (event.clientY - rect.top) / Math.max(1, rect.height)
      target.hovering = true
    }

    function handlePointerLeave() {
      target.hovering = false
    }

    function handleContextLost(event: Event) {
      event.preventDefault()
      contextLost = true
      stopLoop()
    }

    function handleContextRestored() {
      contextLost = false
      resizeRenderer()
      renderFrame(performance.now() * 0.001)
      startLoop()
    }

    function syncPageVisibility() {
      pageVisible = !document.hidden
      if (pageVisible) startLoop()
      else stopLoop()
    }

    const resizeObserver = new ResizeObserver(() => {
      resizeRenderer()
      renderFrame(performance.now() * 0.001)
    })
    resizeObserver.observe(host)

    const intersectionObserver = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting)
      if (visible) startLoop()
      else stopLoop()
    })
    intersectionObserver.observe(host)

    canvas.addEventListener('webglcontextlost', handleContextLost)
    canvas.addEventListener('webglcontextrestored', handleContextRestored)
    document.addEventListener('visibilitychange', syncPageVisibility)
    host.addEventListener('pointermove', handlePointerMove, { passive: true })
    host.addEventListener('pointerleave', handlePointerLeave, { passive: true })

    resizeRenderer()
    renderFrame(performance.now() * 0.001)
    startLoop()

    return () => {
      stopLoop()
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
      canvas.removeEventListener('webglcontextlost', handleContextLost)
      canvas.removeEventListener('webglcontextrestored', handleContextRestored)
      document.removeEventListener('visibilitychange', syncPageVisibility)
      host.removeEventListener('pointermove', handlePointerMove)
      host.removeEventListener('pointerleave', handlePointerLeave)
      cleanupRenderer?.()
      delete canvas.dataset.renderer
    }
  }, [enabled, hostRef])

  if (!enabled) return null
  return <canvas ref={canvasRef} className="final-cta-shader" aria-hidden="true" />
}
