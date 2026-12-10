// Kit Builder catalogue: sport → product → design → colourway → customise.
// To add a product, add it to a sport's `products` list. `garment` picks the drawing
// (see GARMENTS in KitRender.jsx) and `sizeGuide` is its slug on /size-guide.

export const DESIGNS = [
  { slug: 'classic', name: 'Classic', pattern: 'solid' },
  { slug: 'stripe', name: 'Stripe', pattern: 'stripes' },
  { slug: 'pinstripe', name: 'Pinstripe', pattern: 'pinstripe' },
  { slug: 'hoop', name: 'Hoop', pattern: 'hoops' },
  { slug: 'halves', name: 'Halves', pattern: 'halves' },
  { slug: 'sash', name: 'Sash', pattern: 'sash' },
  { slug: 'chevron', name: 'Chevron', pattern: 'chevron' },
  { slug: 'panel', name: 'Panel', pattern: 'panels' },
  { slug: 'shoulder', name: 'Shoulder', pattern: 'shoulders' },
  { slug: 'fade', name: 'Fade', pattern: 'fade' },
  // Cricket designs, shown only for cricket (see `designs` on the sport).
  { slug: 'cricket-raglan', name: 'Raglan', pattern: 'raglan', only: 'cricket' },
  { slug: 'cricket-sweep', name: 'Sweep', pattern: 'sweep', only: 'cricket' },
  { slug: 'cricket-pace', name: 'Pace', pattern: 'pace', only: 'cricket' },
  { slug: 'cricket-side-panel', name: 'Side Panel', pattern: 'sidePanels', only: 'cricket' },
  { slug: 'cricket-shoulder-fade', name: 'Shoulder Fade', pattern: 'topFade', only: 'cricket' },
]

export const COLOURWAYS = [
  { slug: 'black-cyan', name: 'Black & Cyan', primary: '#0c0e12', secondary: '#22e4f6', trim: '#22e4f6' },
  { slug: 'red-white', name: 'Red & White', primary: '#d71920', secondary: '#ffffff', trim: '#ffffff' },
  { slug: 'royal-yellow', name: 'Royal & Yellow', primary: '#1f4fb8', secondary: '#ffd500', trim: '#ffd500' },
  { slug: 'royal-white', name: 'Royal & White', primary: '#1f4fb8', secondary: '#ffffff', trim: '#ffffff' },
  { slug: 'red-black', name: 'Red & Black', primary: '#d71920', secondary: '#0c0e12', trim: '#0c0e12' },
  { slug: 'yellow-green', name: 'Yellow & Green', primary: '#ffd500', secondary: '#0f7b3f', trim: '#0f7b3f' },
  { slug: 'sky-navy', name: 'Sky & Navy', primary: '#6cb4ee', secondary: '#13254a', trim: '#13254a' },
  { slug: 'green-white', name: 'Green & White', primary: '#0f7b3f', secondary: '#ffffff', trim: '#ffffff' },
  { slug: 'maroon-sky', name: 'Maroon & Sky', primary: '#7a1230', secondary: '#6cb4ee', trim: '#6cb4ee' },
  { slug: 'navy-white', name: 'Navy & White', primary: '#13254a', secondary: '#ffffff', trim: '#ffffff' },
  { slug: 'orange-black', name: 'Orange & Black', primary: '#ff7a00', secondary: '#0c0e12', trim: '#0c0e12' },
  { slug: 'purple-white', name: 'Purple & White', primary: '#5b2a86', secondary: '#ffffff', trim: '#ffffff' },
  { slug: 'whites-navy', name: 'Whites & Navy', primary: '#f4f1e8', secondary: '#13254a', trim: '#13254a' },
  // Cricket colourways, shown only for cricket.
  { slug: 'whites-green', name: 'Whites & Green', primary: '#f4f1e8', secondary: '#0f7b3f', trim: '#0f7b3f', only: 'cricket' },
  { slug: 'whites-maroon', name: 'Whites & Maroon', primary: '#f4f1e8', secondary: '#7a1230', trim: '#7a1230', only: 'cricket' },
  { slug: 'whites-royal', name: 'Whites & Royal', primary: '#f4f1e8', secondary: '#1f4fb8', trim: '#1f4fb8', only: 'cricket' },
  { slug: 'navy-sky', name: 'Navy & Sky', primary: '#13254a', secondary: '#6cb4ee', trim: '#6cb4ee', only: 'cricket' },
  { slug: 'green-gold', name: 'Green & Gold', primary: '#0f7b3f', secondary: '#ffd500', trim: '#ffd500', only: 'cricket' },
]

// Colours offered for fine-tuning a kit, and for names and numbers.
export const PALETTE = [
  ['#0c0e12', 'Black'],
  ['#ffffff', 'White'],
  ['#8e939b', 'Grey'],
  ['#22e4f6', 'Mako cyan'],
  ['#13254a', 'Navy'],
  ['#1f4fb8', 'Royal'],
  ['#6cb4ee', 'Sky'],
  ['#0f7b3f', 'Green'],
  ['#7ac943', 'Lime'],
  ['#ffd500', 'Yellow'],
  ['#ffb000', 'Amber'],
  ['#ff7a00', 'Orange'],
  ['#d71920', 'Red'],
  ['#7a1230', 'Maroon'],
  ['#5b2a86', 'Purple'],
  ['#ec4899', 'Pink'],
]

// `sizes: []` hides the size column in Team Details (for items that don't come in sizes).
const item = (name, garment, sizeGuide, about, extra = {}) => ({ slug: slugify(name), name, garment, sizeGuide, about, ...extra })
const noSizes = { sizes: [] }

function slugify(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

const shorts = (sport, partner = 'shirt') => item(`${sport} Shorts`, 'shorts', 'football-shorts', `Shorts to match your ${partner}.`)
const socks = (sport) => item(`${sport} Socks`, 'socks', null, 'Socks with a contrast top band.')

export const SPORTS = [
  {
    slug: 'football',
    name: 'Football',
    cover: { design: 'stripe', colourway: 'black-cyan' },
    products: [
      item('Football Shirt', 'shirt', 'short-sleeved-football-shirts', 'Short sleeve shirt with a crew neck.'),
      item('Goalkeeper Shirt', 'longSleeve', 'long-sleeved-football-shirts', 'Long sleeve shirt for goalkeepers.'),
      shorts('Football'),
      socks('Football'),
      item('Goalkeeper Shorts', 'shorts', 'football-shorts', 'Shorts to match your goalkeeper shirt.'),
      item('Football Training Top', 'quarterZip', 'quarter-zip-training-tops', 'Quarter zip top for training and warm-ups.'),
      item('Football Training Pants', 'trousers', 'tracksuit-bottoms', 'Full length training pants with a fitted waistband.'),
    ],
  },
  {
    slug: 'rugby',
    name: 'Rugby',
    cover: { design: 'hoop', colourway: 'maroon-sky' },
    products: [
      item('Rugby Shirt', 'rugby', 'bowls-and-polo-shirts', 'Short sleeve shirt with a placket collar.'),
      shorts('Rugby'),
      socks('Rugby'),
      item('Rugby Training Top', 'quarterZip', 'quarter-zip-training-tops', 'Quarter zip top for training and warm-ups.'),
      item('Rugby Training Pants', 'trousers', 'tracksuit-bottoms', 'Full length training pants with a fitted waistband.'),
      item('Rugby Base Layer Leggings', 'leggings', 'tight-fit-training-bottoms', 'Tight fit leggings to wear under shorts.'),
    ],
  },
  {
    slug: 'cricket',
    name: 'Cricket',
    cover: { design: 'cricket-sweep', colourway: 'navy-sky' },
    // Cricket kit: traditional whites with club-colour trim, or coloured shirts for limited-overs cricket.
    designs: ['classic', 'cricket-raglan', 'cricket-sweep', 'cricket-pace', 'cricket-side-panel', 'cricket-shoulder-fade'],
    colourways: ['whites-navy', 'whites-green', 'whites-maroon', 'whites-royal', 'navy-sky', 'royal-yellow', 'green-gold', 'maroon-sky', 'black-cyan', 'orange-black'],
    products: [
      item('Cricket Shirt', 'polo', 'bowls-and-polo-shirts', 'Short sleeve playing shirt with a polo collar and button placket. Wear it in traditional whites or in club colours for limited-overs games.'),
      item('Cricket Sweater', 'sweater', 'hoodies-and-sweatshirts', 'Sleeveless cable-knit V-neck with club-colour stripes at the neck and hem.', { designs: ['classic'] }),
      item('Cricket Pants', 'trousers', 'tracksuit-bottoms', 'Full length playing trousers with a fitted waistband.', { designs: ['classic'] }),
      item('Cricket Helmet', 'helmet', null, 'Batting helmet shell and peak in your club colours, with a steel face guard.', { sizes: ['Youth', 'Small', 'Medium', 'Large'], designs: ['classic'] }),
      item('Cricket Cap', 'cap', null, 'Six-panel cap with a peak in your club colours.', { ...noSizes, designs: ['classic'] }),
      item('Cricket Training Top', 'longSleeve', 'long-sleeved-football-shirts', 'Long sleeve top for training and cooler days.'),
    ],
  },
  {
    slug: 'hockey',
    name: 'Hockey',
    cover: { design: 'pinstripe', colourway: 'sky-navy' },
    products: [item('Hockey Shirt', 'shirt', 'short-sleeved-football-shirts', 'Short sleeve shirt with a crew neck.'), shorts('Hockey'), socks('Hockey')],
  },
  {
    slug: 'netball',
    name: 'Netball',
    cover: { design: 'panel', colourway: 'yellow-green' },
    products: [item('Netball Vest', 'vest', 'athletics-vests', 'Sleeveless top with a scoop neck.'), shorts('Netball', 'vest')],
  },
  {
    slug: 'basketball',
    name: 'Basketball',
    cover: { design: 'shoulder', colourway: 'orange-black' },
    products: [item('Basketball Vest', 'vest', 'athletics-vests', 'Sleeveless top with a scoop neck.'), shorts('Basketball', 'vest')],
  },
  {
    slug: 'athletics',
    name: 'Athletics & Leggings',
    cover: { design: 'chevron', colourway: 'purple-white' },
    products: [
      item('Running Vest', 'vest', 'athletics-vests', 'Sleeveless running vest.'),
      item('Running Shorts', 'shorts', 'football-shorts', 'Shorts to match your vest.'),
      item('Leggings', 'leggings', 'tight-fit-training-bottoms', 'Full length leggings with a contrast waistband.'),
    ],
  },
  {
    slug: 'darts',
    name: 'Darts',
    cover: { design: 'sash', colourway: 'red-black' },
    products: [item('Darts Shirt', 'polo', 'bowls-and-polo-shirts', 'Short sleeve shirt with a polo collar.')],
  },
  {
    slug: 'bowls',
    name: 'Bowls',
    cover: { design: 'fade', colourway: 'navy-white' },
    products: [item('Bowls Shirt', 'polo', 'bowls-and-polo-shirts', 'Short sleeve shirt with a polo collar.')],
  },
  {
    slug: 'american-football',
    name: 'American Football',
    cover: { design: 'shoulder', colourway: 'green-white' },
    products: [item('American Football Jersey', 'shirt', 'short-sleeved-football-shirts', 'Short sleeve jersey with a crew neck.')],
  },
  {
    slug: 'rowing',
    name: 'Rowing',
    cover: { design: 'halves', colourway: 'royal-white' },
    products: [
      item('Rowing Vest', 'vest', 'athletics-vests', 'Sleeveless vest.'),
      item('Rowing Leggings', 'leggings', 'tight-fit-training-bottoms', 'Full length leggings with a contrast waistband.'),
    ],
  },
  {
    slug: 'training-tops',
    name: 'Quarter Zip Tops',
    cover: { design: 'panel', colourway: 'black-cyan' },
    products: [
      item('Quarter Zip Top', 'quarterZip', 'quarter-zip-training-tops', 'Long sleeve top with a short zip at the neck.'),
      item('Long Sleeve Training Top', 'longSleeve', 'long-sleeved-football-shirts', 'Long sleeve top with a crew neck.'),
    ],
  },
  {
    slug: 'fleeces',
    name: 'Fleeces',
    cover: { design: 'shoulder', colourway: 'navy-white' },
    products: [item('Quarter Zip Fleece', 'quarterZip', 'hoodies-and-sweatshirts', 'Warm long sleeve fleece with a short zip at the neck.')],
  },
  {
    slug: 'bobble-hats',
    name: 'Bobble Hats',
    cover: { design: 'hoop', colourway: 'royal-yellow' },
    products: [item('Bobble Hat', 'bobbleHat', null, 'Knitted hat with a turn-up and a bobble.', noSizes)],
  },
  {
    slug: 'bucket-hats',
    name: 'Bucket Hats',
    cover: { design: 'classic', colourway: 'sky-navy' },
    products: [item('Bucket Hat', 'bucketHat', null, 'Bucket hat with a contrast band.', noSizes)],
  },
  {
    slug: 'ties',
    name: 'Ties',
    cover: { design: 'sash', colourway: 'navy-white' },
    products: [item('Club Tie', 'tie', null, 'Club tie in your colours.', noSizes)],
  },
  {
    slug: 'scrunchies',
    name: 'Scrunchies',
    cover: { design: 'stripe', colourway: 'purple-white' },
    products: [item('Scrunchie', 'scrunchie', null, 'Hair scrunchie in your team colours.', noSizes)],
  },
  {
    slug: 'sliders',
    name: 'Sliders',
    cover: { design: 'classic', colourway: 'black-cyan' },
    products: [item('Sliders', 'sliders', null, 'Sliders with a strap in your club colours.', noSizes)],
  },
]

export const findSport = (slug) => SPORTS.find((s) => s.slug === slug)
export const findProduct = (sport, slug) => sport?.products.find((p) => p.slug === slug)
export const findDesign = (slug) => DESIGNS.find((d) => d.slug === slug)
export const findColourway = (slug) => COLOURWAYS.find((c) => c.slug === slug)

/** Designs offered for an item: its own list, its sport's list, or the standard designs. */
export function designsFor(sport, product) {
  const slugs = product?.designs ?? sport?.designs
  return slugs ? slugs.map(findDesign).filter(Boolean) : DESIGNS.filter((d) => !d.only)
}

/** Colourways offered for a sport. */
export function colourwaysFor(sport) {
  return sport?.colourways ? sport.colourways.map(findColourway).filter(Boolean) : COLOURWAYS.filter((c) => !c.only)
}

export const kitPath = (...parts) => ['/kit-builder', ...parts.filter(Boolean)].join('/')

// Categories on the first Kit Builder page. Each opens a page with its sports and items.
export const KIT_CATEGORIES = [
  { slug: 'team-sports', name: 'Team Sports', image: 'football', text: 'Football, rugby, cricket, hockey, netball and more.', sports: ['football', 'rugby', 'cricket', 'hockey', 'netball', 'basketball', 'american-football'] },
  { slug: 'athletics', name: 'Athletics & Rowing', image: 'athletics', text: 'Running vests, shorts, leggings and rowing kit.', sports: ['athletics', 'rowing'] },
  { slug: 'club-shirts', name: 'Darts & Bowls', image: 'bowls', text: 'Polo shirts for darts and bowls clubs.', sports: ['darts', 'bowls'] },
  { slug: 'training-wear', name: 'Training Wear', image: 'training-tops', text: 'Quarter zip tops, training tops and fleeces.', sports: ['training-tops', 'fleeces'] },
  { slug: 'hats', name: 'Hats', image: 'bobble-hats', text: 'Bobble hats and bucket hats in your colours.', sports: ['bobble-hats', 'bucket-hats'] },
  { slug: 'accessories', name: 'Accessories', image: 'ties', text: 'Club ties, scrunchies and sliders.', sports: ['ties', 'scrunchies', 'sliders'] },
]
export const findCategory = (slug) => KIT_CATEGORIES.find((c) => c.slug === slug)
export const categoryOf = (sportSlug) => KIT_CATEGORIES.find((c) => c.sports.includes(sportSlug))

// Groups for the Kit Builder menu in the header.
export const KIT_MENU = [
  { title: 'Select a Kit', slugs: ['athletics', 'american-football', 'basketball', 'bowls', 'cricket', 'darts', 'football', 'hockey', 'netball', 'rowing', 'rugby'] },
  { title: 'Training Wear', slugs: ['training-tops', 'fleeces'] },
  { title: 'Accessories', slugs: ['bobble-hats', 'bucket-hats', 'ties', 'scrunchies', 'sliders'] },
]
