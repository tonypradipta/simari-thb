import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { classifyScore, getMatrixScore, LEVEL_HEX } from '@/lib/risk-engine'

const BACKGROUND = '#08203c'
const GRID = 5
const SPACING = 1.12
const WATER_SIZE = 46
const WATER_SEGMENTS = 110

// Satu siklus tetesan: melayang ke atas pilar tujuan, lalu jatuh.
const HOVER_SECONDS = 2.1
const FALL_SECONDS = 0.5
const HOVER_GAP = 1.2 // jarak tetesan dari puncak pilar tujuan
const RISE_SECONDS = 1.5
// Putaran terjauh adegan (ayunan pelan + gerakan mouse), dipakai juga untuk menghitung ukuran.
const SWAY = 0.1
const POINTER_TURN = 0.14
const MAX_TURN = SWAY + POINTER_TURN
const WAVE_SPEED = 3.4
const WAVE_LIFE = 5

interface Pillar {
  mesh: THREE.Mesh
  height: number
  delay: number
}

interface Wave {
  x: number
  z: number
  start: number
}

interface Splash {
  mesh: THREE.Mesh
  velocity: THREE.Vector3
}

const easeOutBack = (x: number) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2)
const easeInOut = (x: number) => x * x * (3 - 2 * x)
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/**
 * Matriks risiko 5x5 sebagai pilar yang muncul dari air. Tinggi dan warna pilar mengikuti skor resmi.
 * Tetesan air jatuh ke pilar, riaknya menggerakkan air dan pilar di sekitarnya.
 * Mengembalikan fungsi untuk menghentikan dan membersihkan adegan.
 */
export function mountLoginScene(container: HTMLElement, avoided: HTMLElement[], reducedMotion: boolean): () => void {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 0.95
  renderer.shadowMap.enabled = true
  renderer.domElement.className = 'block size-full'
  container.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(BACKGROUND)
  scene.fog = new THREE.Fog(BACKGROUND, 21, 31)

  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environment = pmrem.fromScene(room, 0.04)
  scene.environment = environment.texture
  scene.environmentIntensity = 0.55
  room.dispose()
  pmrem.dispose()

  const sun = new THREE.DirectionalLight('#e4f4ff', 2.6)
  sun.position.set(-7, 11, 3)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.camera.left = sun.shadow.camera.bottom = -6
  sun.shadow.camera.right = sun.shadow.camera.top = 6
  sun.shadow.bias = -0.0008
  sun.shadow.normalBias = 0.03
  scene.add(sun)
  const rim = new THREE.PointLight('#55a6e8', 60, 22)
  rim.position.set(6, 4, -6)
  scene.add(rim)

  const world = new THREE.Group()
  scene.add(world)

  // Pilar matriks: dampak ke kanan, kemungkinan ke belakang.
  const pillars: Pillar[] = []
  for (let likelihood = 1; likelihood <= GRID; likelihood++) {
    for (let impact = 1; impact <= GRID; impact++) {
      const score = getMatrixScore(likelihood, impact)
      const height = 0.45 + (score / 25) * 2.5
      const depth = height + 1.4 // sisanya terendam air
      const geometry = new RoundedBoxGeometry(0.98, depth, 0.98, 4, 0.1)
      geometry.translate(0, -depth / 2, 0) // titik acuan di puncak pilar
      const mesh = new THREE.Mesh(
        geometry,
        new THREE.MeshPhysicalMaterial({
          color: LEVEL_HEX[classifyScore(score)],
          roughness: 0.22,
          clearcoat: 0.7,
          clearcoatRoughness: 0.05,
          envMapIntensity: 0.7,
        }),
      )
      mesh.position.set((impact - 3) * SPACING, 0, (3 - likelihood) * SPACING)
      mesh.castShadow = mesh.receiveShadow = true
      world.add(mesh)
      pillars.push({ mesh, height, delay: (impact + likelihood - 2) * 0.09 })
    }
  }

  const waterGeometry = new THREE.PlaneGeometry(WATER_SIZE, WATER_SIZE, WATER_SEGMENTS, WATER_SEGMENTS)
  waterGeometry.rotateX(-Math.PI / 2)
  const water = new THREE.Mesh(
    waterGeometry,
    new THREE.MeshPhysicalMaterial({ color: '#0d5c94', roughness: 0.24, metalness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.2, envMapIntensity: 0.5, specularIntensity: 0.6 }),
  )
  water.receiveShadow = true
  world.add(water)

  // Tanpa transmission: di atas latar gelap air yang benar-benar bening akan tampak hitam.
  const dropMaterial = new THREE.MeshPhysicalMaterial({
    color: '#6fc3f7',
    emissive: '#1d6fb0',
    emissiveIntensity: 0.55,
    roughness: 0.04,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.4,
    transparent: true,
    opacity: 0.92,
  })
  const profile: THREE.Vector2[] = []
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI // dasar bulat ke ujung runcing
    profile.push(new THREE.Vector2(Math.sin(a) * Math.pow(Math.cos(a / 2), 1.1) * 0.52, -Math.cos(a) * 0.6))
  }
  const drop = new THREE.Mesh(new THREE.LatheGeometry(profile, 48), dropMaterial)
  world.add(drop)

  const splashGeometry = new THREE.SphereGeometry(0.085, 14, 10)
  const splashMaterial = new THREE.MeshPhysicalMaterial({ color: '#7fccf9', emissive: '#1d6fb0', emissiveIntensity: 0.4, roughness: 0.05, clearcoat: 1, envMapIntensity: 2 })
  const splashes: Splash[] = Array.from({ length: 16 }, () => {
    const mesh = new THREE.Mesh(splashGeometry, splashMaterial)
    mesh.visible = false
    world.add(mesh)
    return { mesh, velocity: new THREE.Vector3() }
  })

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60)

  let waves: Wave[] = []
  let target = pillars[12]
  // Posisi melayang sebelumnya: x, tinggi, z
  const from = new THREE.Vector3(target.mesh.position.x, target.height + HOVER_GAP, target.mesh.position.z)
  let cycleStart = RISE_SECONDS
  let now = 0

  const waveAt = (x: number, z: number): number => {
    let y = 0
    for (const wave of waves) {
      const distance = Math.hypot(x - wave.x, z - wave.z)
      const age = now - wave.start
      const behindFront = WAVE_SPEED * age - distance
      if (behindFront <= 0) continue
      y -= Math.sin(behindFront * 3.4) * 0.34 * Math.exp(-behindFront * 0.42 - distance * 0.13) * (1 - age / WAVE_LIFE)
    }
    return y
  }

  const updateWater = () => {
    const position = waterGeometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i)
      const z = position.getZ(i)
      const swell = 
        Math.sin(x * 0.9 + now * 0.9) * 0.05 +
        Math.cos(z * 1.2 - now * 0.75 + x * 0.5) * 0.045 +
        Math.sin(x * 1.9 - z * 1.5 + now * 1.5) * 0.022
      position.setY(i, swell + waveAt(x, z))
    }
    position.needsUpdate = true
    waterGeometry.computeVertexNormals()
  }

  const updatePillars = () => {
    for (const { mesh, height, delay } of pillars) {
      const rise = easeOutBack(clamp01((now - delay) / RISE_SECONDS))
      mesh.position.y = -0.4 + rise * (height + 0.4) + waveAt(mesh.position.x, mesh.position.z) * 0.9
    }
  }

  const burst = (x: number, y: number, z: number) => {
    splashes.forEach(({ mesh, velocity }, i) => {
      const angle = (i / splashes.length) * Math.PI * 2 + Math.random() * 0.4
      const speed = 0.9 + Math.random() * 1.3
      velocity.set(Math.cos(angle) * speed, 2.4 + Math.random() * 2, Math.sin(angle) * speed)
      mesh.position.set(x, y + 0.05, z)
      mesh.scale.setScalar(0.5 + Math.random() * 0.9)
      mesh.visible = true
    })
  }

  const updateDrop = (dt: number) => {
    const elapsed = now - cycleStart
    const { x, z } = target.mesh.position
    const hover = target.height + HOVER_GAP
    if (elapsed < HOVER_SECONDS) {
      const k = easeInOut(clamp01(elapsed / (HOVER_SECONDS * 0.75)))
      const size = easeOutBack(clamp01(elapsed / 0.7))
      drop.visible = elapsed > 0
      drop.scale.setScalar(Math.max(0.001, size))
      drop.position.set(
        THREE.MathUtils.lerp(from.x, x, k),
        THREE.MathUtils.lerp(from.y, hover, k) + Math.sin(now * 2.2) * 0.08,
        THREE.MathUtils.lerp(from.z, z, k),
      )
    } else {
      const fall = clamp01((elapsed - HOVER_SECONDS) / FALL_SECONDS)
      const top = target.mesh.position.y
      drop.scale.set(1 - fall * 0.18, 1 + fall * 0.3, 1 - fall * 0.18)
      drop.position.set(x, THREE.MathUtils.lerp(hover, top + 0.5, fall * fall), z)
      if (fall >= 1) {
        burst(x, top, z)
        waves = [...waves.filter((w) => now - w.start < WAVE_LIFE), { x, z, start: now }]
        from.set(x, hover, z)
        const others = pillars.filter((p) => p !== target)
        target = others[Math.floor(Math.random() * others.length)]
        cycleStart = now + 0.35
        drop.visible = false
      }
    }

    for (const { mesh, velocity } of splashes) {
      if (!mesh.visible) continue
      velocity.y -= 9 * dt
      mesh.position.addScaledVector(velocity, dt)
      if (mesh.position.y < -0.2) mesh.visible = false
    }
  }

  camera.position.set(-0.62, 0.62, 0.72).normalize().multiplyScalar(20)
  camera.lookAt(0, 1.6, 0)

  let width = 0
  let height = 0

  // Titik terluar adegan (pilar dan tetesan di atas tiap pilar) pada putaran paling kiri, tengah, dan kanan.
  const outline: THREE.Vector3[] = []
  for (const angle of [-MAX_TURN, 0, MAX_TURN]) {
    for (const { mesh, height: top } of pillars) {
      const { x, z } = mesh.position
      const hover = top + HOVER_GAP
      const points = [
        [x - 0.5, top, z - 0.5], [x + 0.5, top, z - 0.5], [x - 0.5, top, z + 0.5], [x + 0.5, top, z + 0.5],
        [x - 0.5, 0, z + 0.5], [x + 0.5, 0, z + 0.5], [x - 0.5, 0, z - 0.5],
        [x, hover + 0.7, z], [x - 0.45, hover, z], [x + 0.45, hover, z], [x, hover, z + 0.45],
      ]
      for (const [px, py, pz] of points) outline.push(new THREE.Vector3(px, py, pz).applyAxisAngle(THREE.Object3D.DEFAULT_UP, angle))
    }
  }

  /** Cari ukuran terbesar yang tetap utuh di dalam panel dan tidak menimpa elemen [data-scene-avoid]. */
  const fitScene = (): { zoom: number; x: number; y: number } => {
    const points = outline.map((p) => {
      const v = p.clone().project(camera)
      return [(v.x * width) / 2, (-v.y * height) / 2]
    })
    const xs = points.map((p) => p[0])
    const ys = points.map((p) => p[1])
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const padX = Math.max(14, width * 0.03)
    const padTop = Math.max(10, height * 0.03)
    const padBottom = height < 400 ? 34 : height * 0.02 // di HP, 24px terbawah tertutup panel form
    const roomX = width - padX * 2
    const roomY = height - padTop - padBottom
    const frame = container.getBoundingClientRect()
    const gap = 10
    const avoid = avoided
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0)
      .map((r) => ({ left: r.left - frame.left - gap, right: r.right - frame.left + gap, top: r.top - frame.top - gap, bottom: r.bottom - frame.top + gap }))

    const full = Math.min(roomX / (right - left), roomY / (bottom - top))
    const steps = 10
    for (let zoom = full; zoom > full * 0.35; zoom *= 0.96) {
      const slackX = roomX - (right - left) * zoom
      const slackY = roomY - (bottom - top) * zoom
      let best: { zoom: number; x: number; y: number } | null = null
      let bestCost = Infinity
      for (let ix = 0; ix <= steps; ix++) {
        for (let iy = 0; iy <= steps; iy++) {
          // Sedekat mungkin ke tengah panel.
          const cost = Math.abs(ix / steps - 0.5) * slackX + Math.abs(iy / steps - 0.5) * slackY
          if (cost >= bestCost) continue
          const originX = padX - left * zoom + (slackX * ix) / steps
          const originY = padTop - top * zoom + (slackY * iy) / steps
          const hit = points.some(([px, py]) => {
            const x = originX + px * zoom
            const y = originY + py * zoom
            return avoid.some((r) => x > r.left && x < r.right && y > r.top && y < r.bottom)
          })
          if (hit) continue
          best = { zoom, x: originX - width / 2, y: originY - height / 2 }
          bestCost = cost
        }
      }
      if (best) return best
    }
    return { zoom: full * 0.5, x: 0, y: height * 0.2 }
  }

  const resize = () => {
    width = container.clientWidth
    height = container.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.zoom = 1
    camera.clearViewOffset()
    camera.updateMatrixWorld()
    const fit = fitScene()
    camera.zoom = fit.zoom
    camera.setViewOffset(width, height, -fit.x, -fit.y, width, height)
    if (reducedMotion) renderer.render(scene, camera)
  }

  let pointerX = 0
  let pointerY = 0
  const onPointerMove = (e: PointerEvent) => {
    pointerX = (e.clientX / window.innerWidth - 0.5) * 2
    pointerY = (e.clientY / window.innerHeight - 0.5) * 2
  }

  if (reducedMotion) {
    // Satu gambar diam: pilar sudah naik, tetesan melayang di atas matriks.
    now = 10
    waves = [{ x: 0, z: 0, start: 8.6 }]
    updatePillars()
    updateWater()
    drop.position.copy(from)
  }

  const observer = new ResizeObserver(resize)
  observer.observe(container)
  avoided.forEach((el) => observer.observe(el))
  resize()

  let frame = 0
  let last = performance.now()
  const tick = (ms: number) => {
    frame = requestAnimationFrame(tick)
    const dt = Math.min(0.05, Math.max(0, (ms - last) / 1000))
    last = ms
    now += dt
    const ease = 1 - Math.exp(-dt * 3)
    world.rotation.y += (Math.sin(now * 0.22) * SWAY + pointerX * POINTER_TURN - world.rotation.y) * ease
    world.rotation.x += (pointerY * 0.025 - world.rotation.x) * ease
    updatePillars()
    updateWater()
    updateDrop(dt)
    renderer.render(scene, camera)
  }
  if (!reducedMotion) {
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    frame = requestAnimationFrame(tick)
  }

  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    window.removeEventListener('pointermove', onPointerMove)
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      object.geometry.dispose()
      ;(object.material as THREE.Material).dispose()
    })
    sun.dispose()
    environment.dispose()
    renderer.dispose()
    renderer.domElement.remove()
  }
}
