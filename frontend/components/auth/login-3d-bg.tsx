'use client'

import { useEffect, useRef } from 'react'

interface Vec3 {
  x: number
  y: number
  z: number
}

function rotateY(v: Vec3, a: number): Vec3 {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return { x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c }
}

function rotateX(v: Vec3, a: number): Vec3 {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return { x: v.x, y: v.y * c - v.z * s, z: v.y * s + v.z * c }
}

export function Login3DBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let animId = 0
    let width = 0
    let height = 0
    let dpr = 1
    let pointerX = 0
    let pointerY = 0
    let targetX = 0
    let targetY = 0

    // Build a 3D parametric water droplet mesh (latitudes & longitudes)
    const latSteps = 14
    const lonSteps = 18
    const dropletVerts: Vec3[][] = []
    for (let i = 0; i <= latSteps; i++) {
      const u = i / latSteps // 0 (top tip) -> 1 (bottom base)
      const phi = u * Math.PI
      // Teardrop profile: pointed top, rounded bottom bulb
      const profile = Math.sin(phi) * Math.pow(Math.sin(phi * 0.5), 0.72) * 1.45
      const y = -Math.cos(phi) * 1.35 + 0.15
      const ring: Vec3[] = []
      for (let j = 0; j < lonSteps; j++) {
        const theta = (j / lonSteps) * Math.PI * 2
        ring.push({
          x: Math.cos(theta) * profile,
          y,
          z: Math.sin(theta) * profile,
        })
      }
      dropletVerts.push(ring)
    }

    // Concentric 3D water ripples on the surface
    const ripples = [
      { x: -1.4, z: 4.8, phase: 0.0 },
      { x: 1.6, z: 5.8, phase: 0.36 },
      { x: 0.1, z: 3.9, phase: 0.72 },
    ]

    // 3D glossy water bubbles rising through depth
    const bubbles = Array.from({ length: 34 }, (_, idx) => ({
      x: ((idx * 67) % 100) / 11 - 4.5,
      y: ((idx * 43) % 100) / 15 - 3.2,
      z: ((idx * 59) % 100) / 16 + 1.8,
      size: (idx % 4) * 2.1 + 3.2,
      speed: 0.003 + (idx % 5) * 0.001,
      wobble: idx * 0.9,
    }))

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = rect.width
      height = rect.height
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 0.45
      targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 0.28
    }

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', onPointerMove, { passive: true })

    const draw = (timeMs: number) => {
      const t = timeMs * 0.001
      pointerX += (targetX - pointerX) * 0.05
      pointerY += (targetY - pointerY) * 0.05

      ctx.clearRect(0, 0, width, height)

      // Underwater caustic glow gradients
      const g1 = ctx.createRadialGradient(width * 0.78, height * 0.24, 12, width * 0.78, height * 0.24, width * 0.58)
      g1.addColorStop(0, 'rgba(116, 212, 255, 0.30)')
      g1.addColorStop(0.5, 'rgba(40, 125, 184, 0.14)')
      g1.addColorStop(1, 'rgba(7, 24, 45, 0)')
      ctx.fillStyle = g1
      ctx.fillRect(0, 0, width, height)

      const g2 = ctx.createRadialGradient(width * 0.28, height * 0.85, 12, width * 0.28, height * 0.85, width * 0.55)
      g2.addColorStop(0, 'rgba(85, 166, 232, 0.26)')
      g2.addColorStop(1, 'rgba(7, 24, 45, 0)')
      ctx.fillStyle = g2
      ctx.fillRect(0, 0, width, height)

      const fov = Math.min(width, height) * 0.88

      // 1. 3D Undulating Water Surface Mesh + Ripple Interference
      const cols = 30
      const rows = 18
      const projected: ({ x: number; y: number; z: number } | null)[][] = []

      for (let r = 0; r < rows; r++) {
        projected[r] = []
        for (let c = 0; c < cols; c++) {
          const wx = (c - cols / 2) * 0.5
          const wz = r * 0.48 + 2.0

          let rippleHeight = 0
          for (const rp of ripples) {
            const dist = Math.hypot(wx - rp.x, wz - rp.z)
            rippleHeight += Math.sin(dist * 2.4 - t * 2.6 + rp.phase * 6.28) * Math.exp(-dist * 0.28) * 0.24
          }

          const wy =
            Math.sin(wx * 0.55 + t * 1.1) * 0.24 +
            Math.cos(wz * 0.65 - t * 0.85) * 0.18 +
            rippleHeight +
            1.42

          let p = { x: wx, y: wy, z: wz }
          p = rotateX(p, 0.22 + pointerY * 0.32)
          p = rotateY(p, pointerX * 0.42)

          if (p.z <= 0.4) {
            projected[r][c] = null
          } else {
            const scale = fov / p.z
            projected[r][c] = {
              x: width * 0.5 + p.x * scale,
              y: height * 0.58 + p.y * scale,
              z: p.z,
            }
          }
        }
      }

      // Smooth translucent water surface fill ribbons + wave crests
      for (let r = 0; r < rows - 1; r++) {
        const zDepth = r / rows
        const ribbonAlpha = 0.03 + (1 - zDepth) * 0.045
        ctx.fillStyle = `rgba(85, 180, 245, ${ribbonAlpha.toFixed(3)})`
        ctx.beginPath()
        let started = false
        for (let c = 0; c < cols; c++) {
          const pt = projected[r][c]
          if (!pt) continue
          if (!started) {
            ctx.moveTo(pt.x, pt.y)
            started = true
          } else {
            ctx.lineTo(pt.x, pt.y)
          }
        }
        for (let c = cols - 1; c >= 0; c--) {
          const pt = projected[r + 1][c]
          if (pt) ctx.lineTo(pt.x, pt.y)
        }
        ctx.closePath()
        ctx.fill()
      }

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const curr = projected[r][c]
          if (!curr) continue
          const depthAlpha = Math.max(0.06, Math.min(0.45, (11 - curr.z) / 13))

          if (c + 1 < cols && projected[r][c + 1]) {
            const right = projected[r][c + 1]!
            ctx.strokeStyle = `rgba(148, 218, 255, ${depthAlpha.toFixed(3)})`
            ctx.lineWidth = 1.05
            ctx.beginPath()
            ctx.moveTo(curr.x, curr.y)
            ctx.lineTo(right.x, right.y)
            ctx.stroke()
          }
          if (r + 1 < rows && projected[r + 1][c]) {
            const down = projected[r + 1][c]!
            ctx.strokeStyle = `rgba(85, 166, 232, ${(depthAlpha * 0.7).toFixed(3)})`
            ctx.lineWidth = 0.9
            ctx.beginPath()
            ctx.moveTo(curr.x, curr.y)
            ctx.lineTo(down.x, down.y)
            ctx.stroke()
          }
        }
      }

      // 2. Concentric 3D Water Ripple Rings expanding on the water plane
      for (const rp of ripples) {
        const cycle = (t * 0.42 + rp.phase) % 1
        const radius3D = 0.25 + cycle * 2.1
        const alpha = (1 - cycle) * 0.45
        const segs = 28
        ctx.strokeStyle = `rgba(165, 230, 255, ${alpha.toFixed(3)})`
        ctx.lineWidth = 1.4
        ctx.beginPath()
        for (let s = 0; s <= segs; s++) {
          const ang = (s / segs) * Math.PI * 2
          let p: Vec3 = {
            x: rp.x + Math.cos(ang) * radius3D,
            y: 1.38,
            z: rp.z + Math.sin(ang) * radius3D,
          }
          p = rotateX(p, 0.22 + pointerY * 0.32)
          p = rotateY(p, pointerX * 0.42)
          if (p.z <= 0.4) continue
          const scale = fov / p.z
          const sx = width * 0.5 + p.x * scale
          const sy = height * 0.58 + p.y * scale
          if (s === 0) ctx.moveTo(sx, sy)
          else ctx.lineTo(sx, sy)
        }
        ctx.stroke()
      }

      // 3. Rotating 3D Luminous Water Droplet Sculpture (top-right)
      const dropCenterX = width * 0.78
      const dropCenterY = height * 0.30 + Math.sin(t * 1.4) * 6
      const dropProjected = dropletVerts.map((ring) =>
        ring.map((pt) => {
          let p = rotateY(pt, t * 0.45 + pointerX * 1.1)
          p = rotateX(p, 0.16 + Math.sin(t * 0.7) * 0.08 + pointerY * 0.7)
          const z = p.z + 5.2
          const scale = (fov * 0.58) / z
          return {
            x: dropCenterX + p.x * scale,
            y: dropCenterY + p.y * scale,
            z,
          }
        }),
      )

      // Soft core glow inside the 3D water droplet
      const dropGlow = ctx.createRadialGradient(dropCenterX - 8, dropCenterY + 6, 4, dropCenterX, dropCenterY + 10, fov * 0.22)
      dropGlow.addColorStop(0, 'rgba(155, 226, 255, 0.34)')
      dropGlow.addColorStop(0.6, 'rgba(40, 125, 184, 0.14)')
      dropGlow.addColorStop(1, 'rgba(16, 45, 80, 0)')
      ctx.fillStyle = dropGlow
      ctx.beginPath()
      ctx.arc(dropCenterX, dropCenterY + 10, fov * 0.22, 0, Math.PI * 2)
      ctx.fill()

      for (let i = 0; i <= latSteps; i++) {
        for (let j = 0; j < lonSteps; j++) {
          const curr = dropProjected[i][j]
          const nextLon = dropProjected[i][(j + 1) % lonSteps]
          const alpha = Math.max(0.12, Math.min(0.55, (6.8 - curr.z) / 3.5))
          ctx.strokeStyle = `rgba(165, 232, 255, ${alpha.toFixed(3)})`
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(curr.x, curr.y)
          ctx.lineTo(nextLon.x, nextLon.y)
          ctx.stroke()

          if (i < latSteps) {
            const nextLat = dropProjected[i + 1][j]
            ctx.strokeStyle = `rgba(110, 198, 248, ${(alpha * 0.85).toFixed(3)})`
            ctx.beginPath()
            ctx.moveTo(curr.x, curr.y)
            ctx.lineTo(nextLat.x, nextLat.y)
            ctx.stroke()
          }
        }
      }

      // 4. Rising 3D Glossy Water Bubbles with specular highlight
      for (const b of bubbles) {
        if (!reducedMotion) {
          b.y -= b.speed
          if (b.y < -3.4) b.y = 3.2
        }
        const driftedX = b.x + Math.sin(t * 1.1 + b.wobble) * 0.14
        const p = rotateY({ x: driftedX, y: b.y, z: b.z }, pointerX * 0.28)
        const scale = fov / (p.z + 2.4)
        const sx = width * 0.5 + p.x * scale
        const sy = height * 0.5 + p.y * scale
        const r = Math.max(1.8, (b.size * 3.5) / (p.z + 2.2))
        const alpha = Math.max(0.14, Math.min(0.62, (9 - p.z) / 9.5))

        // Bubble body
        const bGrad = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.35, r * 0.1, sx, sy, r)
        bGrad.addColorStop(0, `rgba(225, 248, 255, ${(alpha * 0.95).toFixed(3)})`)
        bGrad.addColorStop(0.5, `rgba(110, 200, 250, ${(alpha * 0.38).toFixed(3)})`)
        bGrad.addColorStop(1, `rgba(40, 125, 184, ${(alpha * 0.12).toFixed(3)})`)
        ctx.fillStyle = bGrad
        ctx.beginPath()
        ctx.arc(sx, sy, r, 0, Math.PI * 2)
        ctx.fill()

        ctx.strokeStyle = `rgba(190, 238, 255, ${(alpha * 0.65).toFixed(3)})`
        ctx.lineWidth = 0.8
        ctx.stroke()
      }

      if (!reducedMotion) {
        animId = window.requestAnimationFrame(draw)
      }
    }

    if (reducedMotion) {
      draw(0)
    } else {
      animId = window.requestAnimationFrame(draw)
    }

    return () => {
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onPointerMove)
      if (animId) window.cancelAnimationFrame(animId)
    }
  }, [])

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-gradient-to-br from-[#07182d] via-[#0f345c] to-[#1a5d93]" aria-hidden>
      <canvas ref={canvasRef} className="block size-full" />
      <div className="absolute -left-24 top-1/4 size-80 rounded-full bg-sky/15 blur-3xl" />
      <div className="absolute -right-20 bottom-1/5 size-96 rounded-full bg-brand-2/25 blur-3xl" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#07182d]/60 via-[#0b223d]/25 to-transparent" />
    </div>
  )
}
