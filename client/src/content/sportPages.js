// Sport landing pages (/sports/<sport>) and their stock pages (/sports/<sport>/shop).
//
// Pictures: each block shows Kit Builder drawings until a photo is added. To use a photo,
// put it in client/public/sports/ and set `image: '/sports/<file>'` on that block.

import { COLOURWAYS, DESIGNS } from '../kitbuilder/data.js'

const whites = { pattern: 'solid', primary: '#f4f1e8', secondary: '#13254a', trim: '#13254a' }
const navy = { pattern: 'solid', primary: '#13254a', secondary: '#f4f1e8', trim: '#f4f1e8' }
const green = { pattern: 'solid', primary: '#0f7b3f', secondary: '#ffd500', trim: '#ffd500' }

const cyan = { pattern: 'stripes', primary: '#0c0e12', secondary: '#22e4f6', trim: '#22e4f6' }
const redWhite = { pattern: 'solid', primary: '#d71920', secondary: '#ffffff', trim: '#ffffff' }
const royal = { pattern: 'solid', primary: '#1f4fb8', secondary: '#ffd500', trim: '#ffd500' }

const maroon = { pattern: 'hoops', primary: '#7a1230', secondary: '#6cb4ee', trim: '#6cb4ee' }
const greenHoops = { pattern: 'hoops', primary: '#0f7b3f', secondary: '#ffffff', trim: '#ffffff' }
const navyRugby = { pattern: 'solid', primary: '#13254a', secondary: '#ffd500', trim: '#ffd500' }

const rowRoyal = { pattern: 'halves', primary: '#1f4fb8', secondary: '#ffffff', trim: '#ffffff' }
const rowNavy = { pattern: 'solid', primary: '#13254a', secondary: '#22e4f6', trim: '#22e4f6' }

export const SPORT_PAGES = {
  // Rowing follows a shorter layout: one hero button, a stock block and a "made for you" block
  // that goes to the contact form rather than the Kit Builder.
  rowing: {
    name: 'Rowing',
    tagline: 'Made for early starts on the water.',
    intro: 'Light, quick-drying kit for crews, clubs and schools, from winter training layers to race day.',
    buttons: [{ label: 'Browse stock', to: '/sports/:sport/shop' }],
    hero: {
      image: null,
      kits: [
        { ...rowNavy, garment: 'leggings' },
        { ...rowRoyal, garment: 'vest' },
        { ...rowNavy, garment: 'quarterZip', pattern: 'shoulders' },
      ],
    },
    blocks: [
      {
        eyebrow: 'Ready to wear',
        title: 'Rowing from stock',
        points: ['Vests, leggings, shorts and training tops in standard sizes.', 'Order as many or as few as you need.'],
        cta: { label: 'Browse rowing', to: '/sports/rowing/shop' },
        image: null,
        kits: [
          { ...rowRoyal, garment: 'vest' },
          { ...rowRoyal, garment: 'leggings', pattern: 'solid' },
        ],
      },
      {
        eyebrow: 'Made for your crew',
        title: 'Kit in your club colours',
        points: ['Need something more personal? Tell us what your crew needs and we will work with you on the design.'],
        cta: { label: 'Contact us', to: '/contact' },
        image: null,
        kits: [
          { ...rowNavy, garment: 'vest', pattern: 'sash' },
          { ...rowNavy, garment: 'shorts' },
        ],
      },
    ],
    tiles: [
      { name: "Men's & Junior", audience: 'men,youth', kit: { ...rowRoyal, garment: 'vest' } },
      { name: "Women's", audience: 'women', kit: { ...rowNavy, garment: 'vest', pattern: 'shoulders' } },
      { name: 'Leggings', search: 'legging', kit: { ...rowNavy, garment: 'leggings' } },
      { name: 'Shorts', search: 'short', kit: { ...rowRoyal, garment: 'shorts', pattern: 'solid' } },
      { name: 'Training Tops', search: 'training', kit: { ...rowRoyal, garment: 'quarterZip', pattern: 'shoulders' } },
    ],
  },
  rugby: {
    name: 'Rugby',
    intro: 'Hard-wearing match shirts, shorts, socks and training wear for your club, or a kit designed in your own colours.',
    hero: {
      image: null,
      kits: [
        { ...maroon, garment: 'shorts', pattern: 'solid', primary: '#13254a' },
        { ...maroon, garment: 'rugby' },
        { ...maroon, garment: 'socks' },
      ],
    },
    blocks: [
      {
        eyebrow: 'Kit Builder',
        title: 'Your design, your colours',
        points: [
          `Choose from ${DESIGNS.length} designs and ${COLOURWAYS.length} colourways, then fine-tune every colour.`,
          'Add your club badge, sponsors, names and numbers.',
          'Save your design and send it to us for a quote.',
        ],
        cta: { label: 'Start designing', to: '/kit-builder/rugby' },
        image: null,
        kits: [
          { ...greenHoops, garment: 'rugby' },
          { ...greenHoops, garment: 'shorts', pattern: 'solid', primary: '#ffffff', trim: '#0f7b3f' },
        ],
      },
      {
        eyebrow: 'Ready to wear',
        title: 'Rugby from stock',
        points: ['Shirts, shorts, socks and training wear in standard sizes.', 'Order as many or as few as you need.'],
        cta: { label: 'Browse rugby stock', to: '/sports/rugby/shop' },
        image: null,
        kits: [
          { ...navyRugby, garment: 'rugby', pattern: 'chevron' },
          { ...navyRugby, garment: 'socks', pattern: 'hoops' },
        ],
      },
      {
        eyebrow: 'Club Shops',
        title: 'A shop for your club',
        points: ['One place for players, parents and supporters to order club kit in their own size.'],
        cta: { label: 'Find out more', to: '/club-shop' },
        image: null,
        kits: [
          { ...maroon, garment: 'quarterZip', pattern: 'shoulders' },
          { ...maroon, garment: 'trousers', pattern: 'solid', primary: '#13254a' },
        ],
      },
    ],
    tiles: [
      { name: "Men's & Junior", audience: 'men,youth', kit: { ...greenHoops, garment: 'rugby' } },
      { name: "Women's", audience: 'women', kit: { ...maroon, garment: 'rugby', pattern: 'halves' } },
      { name: 'Shorts', search: 'short', kit: { ...navyRugby, garment: 'shorts' } },
      { name: 'Socks', search: 'sock', kit: { ...maroon, garment: 'socks' } },
      { name: 'Training', search: 'training', kit: { ...navyRugby, garment: 'quarterZip', pattern: 'shoulders' } },
    ],
  },
  football: {
    name: 'Football',
    intro: 'Matchday kit, training wear and goalkeeper kit for your team, or a kit designed in your own colours.',
    hero: {
      image: null,
      kits: [
        { ...cyan, garment: 'shorts', pattern: 'solid' },
        { ...cyan, garment: 'shirt' },
        { ...cyan, garment: 'socks', pattern: 'solid' },
      ],
    },
    blocks: [
      {
        eyebrow: 'Kit Builder',
        title: 'Your design, your colours',
        points: [
          `Choose from ${DESIGNS.length} designs and ${COLOURWAYS.length} colourways, then fine-tune every colour.`,
          'Add your club badge, sponsors, names and numbers.',
          'Save your design and send it to us for a quote.',
        ],
        cta: { label: 'Start designing', to: '/kit-builder/football' },
        image: null,
        kits: [
          { ...redWhite, garment: 'shirt', pattern: 'sash' },
          { ...redWhite, garment: 'shorts', primary: '#ffffff', trim: '#d71920' },
        ],
      },
      {
        eyebrow: 'Ready to wear',
        title: 'Football from stock',
        points: ['Shirts, shorts, socks and training wear in standard sizes.', 'Order as many or as few as you need.'],
        cta: { label: 'Browse football stock', to: '/sports/football/shop' },
        image: null,
        kits: [
          { ...royal, garment: 'shirt', pattern: 'hoops', secondary: '#13254a' },
          { ...royal, garment: 'socks' },
        ],
      },
      {
        eyebrow: 'Club Shops',
        title: 'A shop for your club',
        points: ['One place for players, parents and supporters to order club kit in their own size.'],
        cta: { label: 'Find out more', to: '/club-shop' },
        image: null,
        kits: [
          { ...cyan, garment: 'quarterZip', pattern: 'shoulders' },
          { ...cyan, garment: 'trousers', pattern: 'solid' },
        ],
      },
    ],
    tiles: [
      { name: "Men's & Junior", audience: 'men,youth', kit: { ...redWhite, garment: 'shirt', pattern: 'stripes' } },
      { name: "Women's", audience: 'women', kit: { ...royal, garment: 'shirt', pattern: 'chevron' } },
      { name: 'Shorts', search: 'short', kit: { ...cyan, garment: 'shorts', pattern: 'solid' } },
      { name: 'Socks', search: 'sock', kit: { ...redWhite, garment: 'socks' } },
      { name: 'Goalkeeper', search: 'goalkeeper', kit: { ...royal, garment: 'longSleeve', primary: '#7ac943', secondary: '#0c0e12', trim: '#0c0e12', pattern: 'shoulders' } },
    ],
  },
  cricket: {
    name: 'Cricket',
    intro: 'Whites, training wear and headgear for your club, or a kit designed in your own colours.',
    hero: {
      image: null,
      kits: [
        { ...whites, garment: 'sweater' },
        { ...whites, garment: 'polo' },
        { ...navy, garment: 'helmet' },
      ],
    },
    blocks: [
      {
        eyebrow: 'Kit Builder',
        title: 'Your design, your colours',
        points: [
          `Choose from ${DESIGNS.length} designs and ${COLOURWAYS.length} colourways, then fine-tune every colour.`,
          'Add your club badge, sponsors, names and numbers.',
          'Save your design and send it to us for a quote.',
        ],
        cta: { label: 'Start designing', to: '/kit-builder/cricket' },
        image: null,
        kits: [
          { ...green, garment: 'polo', pattern: 'shoulders' },
          { ...green, garment: 'sweater' },
        ],
      },
      {
        eyebrow: 'Ready to wear',
        title: 'Cricket from stock',
        points: ['Shirts, trousers, sweaters and caps in standard sizes.', 'Order as many or as few as you need.'],
        cta: { label: 'Browse cricket stock', to: '/sports/cricket/shop' },
        image: null,
        kits: [
          { ...whites, garment: 'trousers' },
          { ...whites, garment: 'polo' },
        ],
      },
      {
        eyebrow: 'Club Shops',
        title: 'A shop for your club',
        points: ['One place for players, parents and supporters to order club kit in their own size.'],
        cta: { label: 'Find out more', to: '/club-shop' },
        image: null,
        kits: [
          { ...navy, garment: 'cap' },
          { ...navy, garment: 'sweater' },
        ],
      },
    ],
    // Tiles on the stock page. `audience` filters by who it's for; `search` looks for a word in product names.
    tiles: [
      { name: "Men's & Junior", audience: 'men,youth', kit: { ...whites, garment: 'polo' } },
      { name: "Women's", audience: 'women', kit: { ...whites, garment: 'sweater' } },
      { name: 'Trousers', search: 'trouser', kit: { ...whites, garment: 'trousers' } },
      { name: 'Caps', search: 'cap', kit: { ...navy, garment: 'cap' } },
      { name: 'Helmets', search: 'helmet', kit: { ...navy, garment: 'helmet' } },
    ],
  },
}

export const findSportPage = (slug) => SPORT_PAGES[slug] ?? null
export const sportPagePath = (slug) => (SPORT_PAGES[slug] ? `/sports/${slug}` : null)
