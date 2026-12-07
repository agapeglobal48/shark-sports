import { LOGO } from '../config.js'

const cache = new Map()
export function toDataUrl(src) {
  if (!cache.has(src)) cache.set(src, readAsDataUrl(src))
  return cache.get(src)
}
async function readAsDataUrl(src) {
  const blob = await (await fetch(src)).blob()
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.readAsDataURL(blob)
  })
}

// Draws an SVG to an image. Linked images (the Mako logo) are inlined first,
// because a standalone SVG image can't load other files.
export async function svgToImage(svg, { width = 1000, height = 1100 } = {}) {
  const copy = svg.cloneNode(true)
  copy.setAttribute('width', String(width))
  copy.setAttribute('height', String(height))
  const logoData = await toDataUrl(LOGO)
  copy.querySelectorAll('image').forEach((img) => {
    if (img.getAttribute('href') === LOGO) img.setAttribute('href', logoData)
  })
  const source = new XMLSerializer().serializeToString(copy)
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Image export failed.'))
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`
  })
}

