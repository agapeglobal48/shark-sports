import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { KitFace } from './KitRender.jsx'
import { GARMENTS } from './garments.js'
import { svgToImage } from './exportSvg.js'

// 3D kit viewer. Each garment's outline (the same drawing as the 2D kit) is "inflated" into a
// rounded shell, front and back, as if worn on an invisible mannequin. The customer's design is
// drawn flat (no painted shading) and wrapped onto it, and real lights give the shape.
// Drag to spin it all the way round.

const W = 400 // drawing size, in SVG units
const H = 440
const SCALE = 0.01 // SVG units → scene units
const CELL = 1.6 // SVG units per point of the shape grid
const TEX_W = 1024
const TEX_H = Math.round((TEX_W * H) / W)

/** Which grid points are fabric, from the garment's front outline, and which outside points are openings. */
function silhouette(garment) {
  const cols = Math.floor(W / CELL) + 1
  const rows = Math.floor(H / CELL) + 1
  const canvas = document.createElement('canvas')
  canvas.width = cols
  canvas.height = rows
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.translate(0.5, 0.5)
  ctx.scale(1 / CELL, 1 / CELL)
  const rule = garment.evenOdd ? 'evenodd' : 'nonzero'
  for (const d of [garment.front, garment.neck, garment.neckBand, ...(garment.collar ?? [])].filter(Boolean)) ctx.fill(new Path2D(d), rule)
  const px = ctx.getImageData(0, 0, cols, rows).data
  const inside = new Uint8Array(cols * rows)
  for (let k = 0; k < inside.length; k++) inside[k] = px[k * 4 + 3] > 127 ? 1 : 0
  // Openings: a thick line drawn along each open edge marks the empty space just past it.
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, cols, rows)
  ctx.translate(0.5, 0.5)
  ctx.scale(1 / CELL, 1 / CELL)
  ctx.lineWidth = 16
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const line of garment.openings ?? []) {
    ctx.beginPath()
    line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.stroke()
  }
  const op = ctx.getImageData(0, 0, cols, rows).data
  const open = new Uint8Array(cols * rows)
  for (let k = 0; k < open.length; k++) open[k] = !inside[k] && op[k * 4 + 3] > 60 ? 1 : 0
  return { cols, rows, inside, open }
}

/** Distance (in grid steps) from every point to the nearest closed edge. Openings don't count as edges. */
function distanceToEdge({ cols, rows, inside, open }) {
  const d = new Float32Array(cols * rows)
  for (let k = 0; k < d.length; k++) d[k] = inside[k] || open[k] ? 1e9 : 0
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? 0 : d[y * cols + x])
  const D = Math.SQRT2
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const k = y * cols + x
      if (!d[k]) continue
      d[k] = Math.min(d[k], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + D, at(x + 1, y - 1) + D)
    }
  for (let y = rows - 1; y >= 0; y--)
    for (let x = cols - 1; x >= 0; x--) {
      const k = y * cols + x
      if (!d[k]) continue
      d[k] = Math.min(d[k], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + D, at(x - 1, y + 1) + D)
    }
  for (let k = 0; k < d.length; k++) if (!inside[k]) d[k] = 0
  return d
}

/** Largest value within `r` grid steps (square window), done in two passes. */
function maxFilter(src, cols, rows, r) {
  const tmp = new Float32Array(src.length)
  const out = new Float32Array(src.length)
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      let m = 0
      for (let i = Math.max(0, x - r); i <= Math.min(cols - 1, x + r); i++) m = Math.max(m, src[y * cols + i])
      tmp[y * cols + x] = m
    }
  for (let x = 0; x < cols; x++)
    for (let y = 0; y < rows; y++) {
      let m = 0
      for (let j = Math.max(0, y - r); j <= Math.min(rows - 1, y + r); j++) m = Math.max(m, tmp[j * cols + x])
      out[y * cols + x] = m
    }
  return out
}

const isEdge = (shape, x, y) => {
  const { cols, rows, inside } = shape
  const k = y * cols + x
  return x === 0 || y === 0 || x === cols - 1 || y === rows - 1 || !inside[k - 1] || !inside[k + 1] || !inside[k - cols] || !inside[k + cols]
}
// On the outline, but next to an opening rather than a closed edge.
const atOpening = (shape, x, y) => {
  const { cols, open } = shape
  const k = y * cols + x
  return open[k - 1] || open[k + 1] || open[k - cols] || open[k + cols] || open[k - cols - 1] || open[k - cols + 1] || open[k + cols - 1] || open[k + cols + 1]
}

/**
 * How far the fabric stands out at each point. Each part gets a rounded cross-section sized to its
 * own width: the body a flattened oval like a torso, sleeves, legs and socks nearly round tubes.
 */
function depthField(shape) {
  const { cols, rows, inside } = shape
  const dist = distanceToEdge(shape)
  let max = 0
  for (const v of dist) max = Math.max(max, v)
  // Half-width of the part each point belongs to: the deepest point nearby.
  const local = maxFilter(dist, cols, rows, Math.round(max * 0.45))
  let h = new Float32Array(cols * rows)
  for (let k = 0; k < h.length; k++) {
    if (!inside[k]) continue
    const d = dist[k]
    const w = Math.max(local[k], d, 1)
    const round = 0.6 + 0.3 * (1 - w / max) // the torso is flatter than a sleeve
    h[k] = Math.sqrt(Math.max(0, d * (2 * w - d))) * round * CELL
  }
  // Smooth out ridges along the middle of each part.
  for (let pass = 0; pass < 6; pass++) {
    const next = new Float32Array(h.length)
    for (let y = 1; y < rows - 1; y++)
      for (let x = 1; x < cols - 1; x++) {
        const k = y * cols + x
        if (!inside[k]) continue
        let sum = 0
        let n = 0
        for (let j = -1; j <= 1; j++)
          for (let i = -1; i <= 1; i++) {
            const q = k + j * cols + i
            if (inside[q]) {
              sum += h[q]
              n++
            }
          }
        next[k] = sum / n
      }
    h = next
  }
  // Gentle cloth ripples, fading out towards the edges.
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const k = y * cols + x
      if (!inside[k]) continue
      const sx = x * CELL
      const sy = y * CELL
      const ripple = Math.sin(sx * 0.05 + Math.sin(sy * 0.021) * 2.2) * 0.6 + Math.sin(sy * 0.034 + sx * 0.011) * 0.4
      h[k] += ripple * 2.2 * Math.min(1, dist[k] / (max * 0.35))
    }
  // Closed edges sit at zero depth so the front and back meet there; a few smoothing passes then
  // round the fabric over that seam instead of leaving a flat wall.
  const closed = []
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const k = y * cols + x
      if (inside[k] && isEdge(shape, x, y) && !atOpening(shape, x, y)) closed.push(k)
    }
  for (let pass = 0; pass < 10; pass++) {
    for (const k of closed) h[k] = 0
    const next = new Float32Array(h)
    for (let y = 1; y < rows - 1; y++)
      for (let x = 1; x < cols - 1; x++) {
        const k = y * cols + x
        if (!inside[k] || dist[k] > 9) continue
        let sum = 0
        let n = 0
        for (const q of [k, k - 1, k + 1, k - cols, k + cols]) {
          if (inside[q]) {
            sum += h[q]
            n++
          }
        }
        next[k] = sum / n
      }
    h = next
  }
  for (const k of closed) h[k] = 0
  return { h, dist }
}

/** Grid positions of every fabric point, with the stair-stepped outline smoothed into a clean curve. */
function outlinePositions(shape, dist) {
  const { cols, rows, inside } = shape
  const px = new Float32Array(cols * rows)
  const py = new Float32Array(cols * rows)
  const edge = []
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const k = y * cols + x
      px[k] = x
      py[k] = y
      if (inside[k] && isEdge(shape, x, y)) edge.push(k)
    }
  const onEdge = new Uint8Array(cols * rows)
  for (const k of edge) onEdge[k] = 1
  for (let pass = 0; pass < 8; pass++) {
    const nx = new Float32Array(edge.length)
    const ny = new Float32Array(edge.length)
    edge.forEach((k, e) => {
      let sx = px[k] * 2
      let sy = py[k] * 2
      let n = 2
      for (const q of [k - 1, k + 1, k - cols, k + cols, k - cols - 1, k - cols + 1, k + cols - 1, k + cols + 1]) {
        if (q >= 0 && q < onEdge.length && onEdge[q]) {
          sx += px[q]
          sy += py[q]
          n++
        }
      }
      nx[e] = sx / n
      ny[e] = sy / n
    })
    edge.forEach((k, e) => {
      px[k] = nx[e]
      py[k] = ny[e]
    })
  }
  // Relax the grid just inside the outline too, so it follows the smoothed edge without steps.
  const near = []
  for (let k = 0; k < inside.length; k++) if (inside[k] && !onEdge[k] && dist[k] <= 6) near.push(k)
  for (let pass = 0; pass < 6; pass++) {
    for (const k of near) {
      let sx = 0
      let sy = 0
      let n = 0
      for (const q of [k - 1, k + 1, k - cols, k + cols]) {
        if (inside[q]) {
          sx += px[q]
          sy += py[q]
          n++
        }
      }
      px[k] = sx / n
      py[k] = sy / n
    }
  }
  return { px, py }
}

/** One shell (front or back) of the garment as a mesh geometry. */
function shellGeometry(shape, depth, outline, back, mirrorBack) {
  const { cols, rows, inside } = shape
  const index = new Int32Array(cols * rows).fill(-1)
  const pos = []
  const uv = []
  let n = 0
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const k = y * cols + x
      if (!inside[k]) continue
      index[k] = n++
      const sx = outline.px[k] * CELL
      const sy = outline.py[k] * CELL
      pos.push((sx - W / 2) * SCALE, (H / 2 - sy) * SCALE, depth[k] * SCALE * (back ? -0.9 : 1))
      // Seen from behind, left and right swap, so the back drawing is mirrored (except for items like
      // socks, whose back drawing already has the same outline as the front).
      uv.push(back && mirrorBack ? 1 - sx / W : sx / W, 1 - sy / H)
    }
  const tris = []
  const add = (a, b, c) => (back ? tris.push(a, c, b) : tris.push(a, b, c))
  const ok = (v) => v >= 0
  for (let y = 0; y < rows - 1; y++)
    for (let x = 0; x < cols - 1; x++) {
      const k = y * cols + x
      const a = index[k]
      const b = index[k + 1]
      const c = index[k + cols]
      const d = index[k + cols + 1]
      if (ok(a) && ok(b) && ok(c) && ok(d)) {
        add(a, c, b)
        add(b, c, d)
      } else if (ok(a) && ok(b) && ok(c)) add(a, c, b)
      else if (ok(a) && ok(b) && ok(d)) add(a, d, b)
      else if (ok(a) && ok(c) && ok(d)) add(a, c, d)
      else if (ok(b) && ok(c) && ok(d)) add(b, c, d)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(tris)
  g.computeVertexNormals()
  return g
}

function buildGarment(garmentKey) {
  const garment = GARMENTS[garmentKey] ?? GARMENTS.shirt
  const shape = silhouette(garment)
  const { h: depth, dist } = depthField(shape)
  const outline = outlinePositions(shape, dist)
  const mirrorBack = !garment.sameBack
  return { front: shellGeometry(shape, depth, outline, false, mirrorBack), back: shellGeometry(shape, depth, outline, true, mirrorBack) }
}

function shadowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64)
  g.addColorStop(0, 'rgba(0,0,0,0.55)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

const toRad = (deg) => (deg * Math.PI) / 180

/**
 * props: kit (same as KitFace), angle (degrees to face; 0 = front, 180 = back),
 * onAngleChange(deg) after the customer spins it, onError() if 3D isn't available.
 */
export default function Kit3D({ kit, angle = 0, onAngleChange, onError, label }) {
  const mount = useRef(null)
  const frontSvg = useRef(null)
  const backSvg = useRef(null)
  const api = useRef(null)
  const [ready, setReady] = useState(false)
  const [dragging, setDragging] = useState(false)
  // Kept in refs so a new function from the parent doesn't rebuild the scene.
  const callbacks = useRef({ onError, onAngleChange })
  useEffect(() => {
    callbacks.current = { onError, onAngleChange }
  })

  // Scene setup, once.
  useEffect(() => {
    const el = mount.current
    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    } catch {
      callbacks.current.onError?.()
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    el.appendChild(renderer.domElement)
    renderer.domElement.style.display = 'block'

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100)
    camera.position.set(0, 0.15, 11)
    camera.lookAt(0, 0, 0)

    scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3f47, 1.15))
    const key = new THREE.DirectionalLight(0xffffff, 2.3)
    key.position.set(3, 4, 6)
    const fill = new THREE.DirectionalLight(0xdde6ff, 0.65)
    fill.position.set(-5, 1, 3)
    const rim = new THREE.DirectionalLight(0xffffff, 1.6)
    rim.position.set(-1, 3, -6)
    const rim2 = new THREE.DirectionalLight(0xffffff, 0.8)
    rim2.position.set(4, 2, -4)
    scene.add(key, fill, rim, rim2)

    const group = new THREE.Group()
    scene.add(group)

    const makeTexture = () => {
      const c = document.createElement('canvas')
      c.width = TEX_W
      c.height = TEX_H
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = renderer.capabilities.getMaxAnisotropy()
      return t
    }
    const fabric = (map) =>
      new THREE.MeshPhysicalMaterial({ map, roughness: 0.8, metalness: 0, sheen: 1, sheenRoughness: 0.55, sheenColor: new THREE.Color(0x4a4a4a), side: THREE.DoubleSide })
    const textures = { front: makeTexture(), back: makeTexture() }
    const materials = { front: fabric(textures.front), back: fabric(textures.back) }
    const meshes = { front: new THREE.Mesh(undefined, materials.front), back: new THREE.Mesh(undefined, materials.back) }
    group.add(meshes.front, meshes.back)

    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.1), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }))
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = -2.4
    scene.add(shadow)

    const state = { current: 0, target: 0, velocity: 0, dragging: false, dirty: true, raf: 0, garment: null }

    const resize = () => {
      const { width, height } = el.getBoundingClientRect()
      if (!width || !height) return
      renderer.setSize(width, height, false)
      renderer.domElement.style.width = `${width}px`
      renderer.domElement.style.height = `${height}px`
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      state.dirty = true
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    resize()

    const tick = () => {
      state.raf = requestAnimationFrame(tick)
      if (!state.dragging) {
        if (Math.abs(state.velocity) > 0.02) {
          state.current += state.velocity
          state.velocity *= 0.93
          state.target = state.current
          state.dirty = true
        } else if (Math.abs(state.target - state.current) > 0.05) {
          state.current += (state.target - state.current) * 0.12
          state.dirty = true
        }
      }
      if (!state.dirty) return
      state.dirty = false
      group.rotation.y = toRad(state.current)
      renderer.render(scene, camera)
    }
    tick()

    api.current = {
      // Turn the short way round to face `deg`.
      turnTo(deg) {
        if (state.dragging) return
        const diff = ((((deg - state.current) % 360) + 540) % 360) - 180
        state.target = state.current + diff
        state.velocity = 0
      },
      dragStart() {
        state.dragging = true
        state.velocity = 0
      },
      dragBy(dx, ms) {
        state.current += dx * 0.5
        state.target = state.current
        state.velocity = (dx * 0.5 * 16) / Math.max(8, ms)
        state.dirty = true
      },
      /** Ends a drag; returns the angle it will come to rest at after spinning on. */
      dragEnd() {
        state.dragging = false
        let rest = state.current
        let v = state.velocity
        while (Math.abs(v) > 0.02) {
          rest += v
          v *= 0.93
        }
        return rest
      },
      setGarment(key) {
        if (state.garment === key) return
        state.garment = key
        const g = buildGarment(key)
        meshes.front.geometry?.dispose()
        meshes.back.geometry?.dispose()
        meshes.front.geometry = g.front
        meshes.back.geometry = g.back
        state.dirty = true
      },
      setArtwork(front, back, base) {
        for (const [side, img] of [['front', front], ['back', back]]) {
          const ctx = textures[side].image.getContext('2d')
          // Main colour underneath, so no gap in the artwork ever shows as a hole.
          ctx.fillStyle = base
          ctx.fillRect(0, 0, TEX_W, TEX_H)
          ctx.drawImage(img, 0, 0, TEX_W, TEX_H)
          textures[side].needsUpdate = true
        }
        state.dirty = true
      },
    }

    return () => {
      cancelAnimationFrame(state.raf)
      ro.disconnect()
      for (const m of Object.values(meshes)) m.geometry?.dispose()
      for (const m of Object.values(materials)) m.dispose()
      for (const t of Object.values(textures)) t.dispose()
      shadow.geometry.dispose()
      shadow.material.map.dispose()
      shadow.material.dispose()
      renderer.dispose()
      renderer.domElement.remove()
      api.current = null
    }
  }, [])

  // Shape follows the garment.
  useEffect(() => {
    api.current?.setGarment(kit.garment)
  }, [kit.garment])

  // The parent builds a new kit object on every render; only repaint when the design really changes.
  const design = JSON.stringify(kit)
  // Artwork follows every change to the design (a short pause so typing stays smooth).
  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(async () => {
      if (!frontSvg.current || !backSvg.current) return
      try {
        const size = { width: TEX_W, height: TEX_H }
        const [front, back] = await Promise.all([svgToImage(frontSvg.current, size), svgToImage(backSvg.current, size)])
        if (cancelled || !api.current) return
        api.current.setArtwork(front, back, JSON.parse(design).primary ?? '#888888')
        setReady(true)
      } catch {
        if (!cancelled) callbacks.current.onError?.()
      }
    }, 90)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [design])

  // The parent's "View Back / View Front" button.
  useEffect(() => {
    api.current?.turnTo(angle)
  }, [angle])

  const drag = useRef(null)
  function onPointerDown(e) {
    if (!api.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { last: e.clientX, time: performance.now() }
    api.current.dragStart()
    setDragging(true)
  }
  function onPointerMove(e) {
    if (!api.current || !drag.current) return
    const now = performance.now()
    api.current.dragBy(e.clientX - drag.current.last, now - drag.current.time)
    drag.current = { last: e.clientX, time: now }
  }
  function onPointerUp() {
    if (!drag.current) return
    drag.current = null
    setDragging(false)
    // Report where it comes to rest, so "View Front / Back" knows which side is showing.
    if (api.current) callbacks.current.onAngleChange?.(api.current.dragEnd())
  }

  return (
    <div className="relative h-full w-full">
      <div
        ref={mount}
        role="img"
        aria-label={label}
        className={`h-full w-full touch-pan-y select-none transition-opacity duration-500 ${ready ? 'opacity-100' : 'opacity-0'} ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
      {/* Flat artwork used to paint the 3D garment (not shown) */}
      <div aria-hidden="true" className="pointer-events-none absolute -left-[9999px] top-0 h-[440px] w-[400px] overflow-hidden">
        <KitFace kit={kit} side="front" svgRef={frontSvg} variant="texture" />
        <KitFace kit={kit} side="back" svgRef={backSvg} variant="texture" />
      </div>
    </div>
  )
}
