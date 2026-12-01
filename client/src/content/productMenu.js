// Columns of the Products menu in the header.
// Each item finds products by its search word (and audience for Men / Women / Youth),
// so the links work before matching shop categories exist.

import { sportPagePath } from './sportPages.js'

const item = (label, search = label) => ({ label, search })

export const MENU_SPORTS = ['Cricket', 'Football', 'Rugby', 'Rowing', 'Netball', 'Hockey', 'Athletics', 'Basketball']

export const MENU_AUDIENCES = [
  {
    title: 'Men',
    audience: 'men',
    items: [
      item('Hoodies', 'hood'),
      item('Jackets', 'jacket'),
      item('Pants', 'pant'),
      item('Performance Tops', 'top'),
      item('Polo Shirts', 'polo'),
      item('Shorts', 'short'),
      item('Training T-Shirts', 't-shirt'),
      item('Training Vests', 'vest'),
      item('Compression Garments', 'compression'),
    ],
  },
  {
    title: 'Women',
    audience: 'women',
    items: [
      item('Hoodies', 'hood'),
      item('Jackets', 'jacket'),
      item('Pants', 'pant'),
      item('Leggings', 'legging'),
      item('Performance Tops', 'top'),
      item('Polo Shirts', 'polo'),
      item('Shorts', 'short'),
      item('Training T-Shirts', 't-shirt'),
      item('Skorts', 'skort'),
      item('Sports Hijabs', 'hijab'),
      item('Cycle Shorts', 'cycle'),
      item('Compression Garments', 'compression'),
    ],
  },
  {
    title: 'Youth',
    audience: 'youth',
    items: [
      item('Hoodies', 'hood'),
      item('Jackets', 'jacket'),
      item('Pants', 'pant'),
      item('Performance Tops', 'top'),
      item('Polo Shirts', 'polo'),
      item('Shorts', 'short'),
      item('Training T-Shirts', 't-shirt'),
      item('Compression Garments', 'compression'),
      item('Leggings', 'legging'),
    ],
  },
]

export const MENU_ACCESSORIES = [
  item('Socks', 'sock'),
  item('Bags', 'bag'),
  item('Headwear', 'headwear'),
  item('Equipment', 'equipment'),
  item('Towels', 'towel'),
  item('Footballs', 'football'),
  item('Badges & Patches', 'badge'),
  item('Cricket Equipment', 'cricket'),
]

/** Shop link for a menu item. */
export function shopSearchPath({ search, audience }) {
  const p = new URLSearchParams({ search })
  if (audience) p.set('audience', audience)
  return `/shop?${p}`
}

/** Link for a sport: its landing page if it has one, else the sport filter once that sport exists in Admin → Taxonomy, otherwise a search. */
export function shopSportPath(name, sports = []) {
  // Sports with their own landing page (e.g. Cricket) go there.
  const landing = sportPagePath(name.toLowerCase())
  if (landing) return landing
  const found = sports.find((s) => s.name.toLowerCase() === name.toLowerCase() || s.slug === name.toLowerCase())
  return found ? `/shop?sport=${found.slug}` : shopSearchPath({ search: name })
}
