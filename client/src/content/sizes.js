// Size guides: one page per product type, at /size-guide/<slug>.
//
// HOW TO ADD MEASUREMENTS
// Each product has a `charts` object with one entry per size range (youth, adult, ladies, slim).
// Fill in each size row with your measurements in CENTIMETRES. Inches are worked out on the site.
// 'To fit' columns are the wearer's body size and can be a range, e.g. chestToFit: '86-91'.
// 'Across' columns are the garment laid flat, measured from side to side.
// A range with no numbers yet shows "measurements coming soon".
//
// Example: { size: 'Medium Adult', chestToFit: '96-101', length: 74, chestAcross: 52, waistAcross: 50, hipAcross: 51, sleeve: 21 }

export const COLUMNS = {
  chestToFit: { label: "Chest 'to fit'", how: 'Measure around the fullest part of your chest, under your arms, keeping the tape level.' },
  bustToFit: { label: "Bust 'to fit'", how: 'Measure around the fullest part of your bust, keeping the tape level.' },
  waistToFit: { label: "Waist 'to fit'", how: 'Measure around your natural waistline, the narrowest part of your body.' },
  hipToFit: { label: "Hip 'to fit'", how: 'Stand with your feet together and measure around the widest part of your hips.' },
  age: { label: 'Average age', unit: 'years' },
  length: { label: 'Length' },
  chestAcross: { label: 'Chest across' },
  waistAcross: { label: 'Waist across' },
  hipAcross: { label: 'Hip across' },
  waistHipAcross: { label: 'Waist & hip across' },
  sleeve: { label: 'Sleeve' },
  insideLeg: { label: 'Inside leg', how: 'Measure from the top of your inner thigh down to the bottom of your ankle.' },
}

export const RANGE_LABELS = { youth: 'Youth', adult: 'Adult', ladies: 'Ladies', slim: 'Slim fit' }

const SIZES = {
  youth: ['4X Small Youth', '3X Small Youth', '2X Small Youth', 'Extra Small Youth', 'Small Youth', 'Medium Youth', 'Large Youth', 'Extra Large Youth'],
  adult: ['Small Adult', 'Medium Adult', 'Large Adult', 'Extra Large Adult', '2X Large Adult', '3X Large Adult', '4X Large Adult', '5X Large Adult'],
  ladies: ["Ladies' 6", "Ladies' 8", "Ladies' 10", "Ladies' 12", "Ladies' 14", "Ladies' 16", "Ladies' 18", "Ladies' 20"],
  slim: ['Slim Fit Small Youth', 'Slim Fit Medium Youth', 'Slim Fit Large Youth', 'Slim Fit Extra Large Youth', 'Slim Fit Small Adult', 'Slim Fit Medium Adult', 'Slim Fit Large Adult', 'Slim Fit Extra Large Adult'],
}

// Columns for each kind of garment and size range.
const LAYOUTS = {
  top: {
    youth: ['chestToFit', 'age', 'length', 'chestAcross', 'waistHipAcross', 'sleeve'],
    adult: ['chestToFit', 'length', 'chestAcross', 'waistAcross', 'hipAcross', 'sleeve'],
    ladies: ['bustToFit', 'length', 'chestAcross', 'waistAcross', 'hipAcross', 'sleeve'],
    slim: ['chestToFit', 'length', 'chestAcross', 'waistAcross', 'hipAcross', 'sleeve'],
  },
  vest: {
    youth: ['chestToFit', 'age', 'length', 'chestAcross', 'waistHipAcross'],
    adult: ['chestToFit', 'length', 'chestAcross', 'waistAcross', 'hipAcross'],
    ladies: ['bustToFit', 'length', 'chestAcross', 'waistAcross', 'hipAcross'],
    slim: ['chestToFit', 'length', 'chestAcross', 'waistAcross', 'hipAcross'],
  },
  shorts: {
    youth: ['waistToFit', 'age', 'length', 'waistAcross', 'hipAcross'],
    adult: ['waistToFit', 'hipToFit', 'length', 'waistAcross', 'hipAcross'],
    ladies: ['waistToFit', 'hipToFit', 'length', 'waistAcross', 'hipAcross'],
    slim: ['waistToFit', 'hipToFit', 'length', 'waistAcross', 'hipAcross'],
  },
  trousers: {
    youth: ['waistToFit', 'age', 'length', 'insideLeg', 'waistAcross', 'hipAcross'],
    adult: ['waistToFit', 'hipToFit', 'length', 'insideLeg', 'waistAcross', 'hipAcross'],
    ladies: ['waistToFit', 'hipToFit', 'length', 'insideLeg', 'waistAcross', 'hipAcross'],
    slim: ['waistToFit', 'hipToFit', 'length', 'insideLeg', 'waistAcross', 'hipAcross'],
  },
}

// What measurements A and B on the picture are, for each kind of garment.
export const GUIDES = {
  top: { a: 'length', b: 'chestAcross', aText: 'from the highest point of the shoulder, next to the collar, straight down to the hem', bText: 'straight across the chest, from armpit to armpit' },
  vest: { a: 'length', b: 'chestAcross', aText: 'from the highest point of the shoulder strap straight down to the hem', bText: 'straight across the chest, from armpit to armpit' },
  shorts: { a: 'length', b: 'waistAcross', aText: 'down the side, from the top of the waistband to the hem', bText: 'straight across the top of the waistband, unstretched' },
  trousers: { a: 'length', b: 'waistAcross', aText: 'down the side, from the top of the waistband to the hem', bText: 'straight across the top of the waistband, unstretched' },
}

// ─── Measurements (cm) ───────────────────────────────────
// Typical UK teamwear sizes, used as a guide. One value per size, in the order of SIZES above.
// Replace them with your manufacturer's figures when you have them.
const BASE = {
  top: {
    youth: {
      chestToFit: ['51-56', '56-61', '61-66', '66-71', '71-76', '76-81', '81-86', '86-91'],
      age: ['3-4', '5-6', '7-8', '9-10', '11-12', '12-13', '13-14', '14-15'],
      length: [46, 50, 54, 57, 60, 63, 66, 68],
      chestAcross: [33, 35, 37.5, 40, 42.5, 45, 47.5, 50],
      waistHipAcross: [32, 34, 36.5, 39, 41.5, 44, 46.5, 49],
      sleeve: [13, 14, 15, 16, 17, 18, 19, 20],
      longSleeve: [37, 40, 43, 46, 49, 52, 55, 58],
    },
    adult: {
      chestToFit: ['86-91', '96-101', '106-111', '116-121', '126-131', '136-141', '146-151', '156-161'],
      length: [70, 72, 74, 76, 78, 80, 82, 84],
      chestAcross: [50, 53, 56, 59, 62, 65, 68, 71],
      waistAcross: [48, 51, 54, 57, 60, 63, 66, 69],
      hipAcross: [49, 52, 55, 58, 61, 64, 67, 70],
      sleeve: [20, 21, 22, 23, 24, 25, 26, 27],
      longSleeve: [61, 62, 63, 64, 65, 66, 67, 68],
    },
    ladies: {
      bustToFit: ['76-81', '81-86', '86-91', '91-96', '96-101', '101-106', '106-111', '111-116'],
      length: [62, 63, 64, 65, 66, 67, 68, 69],
      chestAcross: [43, 45.5, 48, 50.5, 53, 55.5, 58, 60.5],
      waistAcross: [39, 41.5, 44, 46.5, 49, 51.5, 54, 56.5],
      hipAcross: [44, 46.5, 49, 51.5, 54, 56.5, 59, 61.5],
      sleeve: [15, 15.5, 16, 16.5, 17, 17.5, 18, 18.5],
      longSleeve: [57, 57.5, 58, 58.5, 59, 59.5, 60, 60.5],
    },
    slim: {
      chestToFit: ['71-76', '76-81', '81-86', '86-91', '91-96', '99-104', '107-112', '115-120'],
      length: [58, 61, 64, 67, 70, 72, 74, 76],
      chestAcross: [39, 41.5, 44, 46.5, 49, 52, 55, 58],
      waistAcross: [37, 39.5, 42, 44.5, 47, 50, 53, 56],
      hipAcross: [38, 40.5, 43, 45.5, 48, 51, 54, 57],
      sleeve: [17, 18, 19, 20, 20, 21, 22, 23],
      longSleeve: [49, 52, 55, 58, 61, 62, 63, 64],
    },
  },
  shorts: {
    youth: {
      waistToFit: ['51-53', '53-56', '56-58', '58-61', '61-64', '64-66', '66-69', '69-71'],
      age: ['3-4', '5-6', '7-8', '9-10', '11-12', '12-13', '13-14', '14-15'],
      length: [30, 32, 34, 36, 38, 40, 42, 43],
      waistAcross: [24, 25, 26.5, 28, 29.5, 31, 32.5, 34],
      hipAcross: [36, 38, 40, 42, 44, 46, 48, 50],
    },
    adult: {
      waistToFit: ['71-76', '81-86', '91-96', '101-106', '111-116', '121-126', '131-136', '141-146'],
      hipToFit: ['91-96', '99-104', '107-112', '115-120', '123-128', '131-136', '139-144', '147-152'],
      length: [44, 45, 46, 47, 48, 49, 50, 51],
      waistAcross: [34, 37, 40, 43, 46, 49, 52, 55],
      hipAcross: [53, 56, 59, 62, 65, 68, 71, 74],
    },
    ladies: {
      waistToFit: ['61-63', '66-68', '71-73', '76-78', '81-83', '86-88', '91-93', '96-98'],
      hipToFit: ['86-88', '91-93', '96-98', '101-103', '106-108', '111-113', '116-118', '121-123'],
      length: [30, 30.5, 31, 31.5, 32, 32.5, 33, 33.5],
      waistAcross: [29, 31.5, 34, 36.5, 39, 41.5, 44, 46.5],
      hipAcross: [47, 49.5, 52, 54.5, 57, 59.5, 62, 64.5],
    },
  },
}
// Trousers share the waist and hip sizes of shorts, with full-length legs.
BASE.trousers = {
  youth: { ...BASE.shorts.youth, length: [58, 64, 70, 76, 82, 87, 92, 96], insideLeg: [40, 45, 50, 55, 60, 65, 69, 72] },
  adult: { ...BASE.shorts.adult, length: [102, 104, 106, 108, 109, 110, 111, 112], insideLeg: [76, 78, 80, 81, 81, 82, 82, 82] },
  ladies: { ...BASE.shorts.ladies, length: [98, 99, 100, 101, 102, 103, 104, 105], insideLeg: [76, 76, 77, 77, 78, 78, 79, 79] },
}
// Vests are cut like a top, a little shorter and with no sleeves.
BASE.vest = Object.fromEntries(Object.entries(BASE.top).map(([r, m]) => [r, { ...m, length: m.length.map((v) => v - 2) }]))

/**
 * One chart per size range. `fit` adjusts the base sizes for a product:
 *   longSleeve: true      use the long sleeve lengths
 *   length / across: n    add n cm to the length / to every 'across' measurement
 */
function charts(kind, ranges, fit = {}) {
  return Object.fromEntries(
    ranges.map((r) => {
      const base = BASE[kind]?.[r] ?? {}
      const columns = LAYOUTS[kind][r]
      const rows = SIZES[r].map((size, i) => {
        const row = { size }
        for (const c of columns) {
          let v = c === 'sleeve' && fit.longSleeve ? base.longSleeve?.[i] : base[c]?.[i]
          if (typeof v === 'number' && c === 'length' && fit.length) v += fit.length
          if (typeof v === 'number' && c.endsWith('Across') && fit.across) v += fit.across
          if (v != null) row[c] = v
        }
        return row
      })
      return [r, { columns, rows }]
    }),
  )
}

const ALL = ['youth', 'adult', 'ladies', 'slim']

export const SIZE_PRODUCTS = [
  { slug: 'long-sleeved-football-shirts', name: 'Long sleeved football shirts', garment: 'longSleeve', kind: 'top', charts: charts('top', ALL, { longSleeve: true }) },
  { slug: 'short-sleeved-football-shirts', name: 'Short sleeved football shirts', garment: 'jersey', kind: 'top', charts: charts('top', ALL) },
  { slug: 'football-shorts', name: 'Football shorts', garment: 'shorts', kind: 'shorts', charts: charts('shorts', ['youth', 'adult', 'ladies']) },
  { slug: 'bowls-and-polo-shirts', name: 'Bowls shirts or polo shirts', garment: 'polo', kind: 'top', charts: charts('top', ALL) },
  { slug: 'tracksuit-and-rain-jackets', name: 'Tracksuit or rain jackets', garment: 'jacket', kind: 'top', charts: charts('top', ['youth', 'adult', 'ladies'], { longSleeve: true, length: 2, across: 2 }) },
  { slug: 'tracksuit-bottoms', name: 'Tracksuit bottoms', garment: 'trousers', kind: 'trousers', charts: charts('trousers', ['youth', 'adult', 'ladies']) },
  { slug: 'quarter-zip-training-tops', name: 'Quarter zip training tops', garment: 'quarterZip', kind: 'top', charts: charts('top', ALL, { longSleeve: true }) },
  { slug: 'tight-fit-training-bottoms', name: 'Tight fit training bottoms', garment: 'leggings', kind: 'trousers', charts: charts('trousers', ['youth', 'adult', 'ladies'], { length: -2, across: -5 }) },
  { slug: 'hoodies-and-sweatshirts', name: 'Hoodies or sweatshirts', garment: 'hoodie', kind: 'top', charts: charts('top', ALL, { longSleeve: true, length: 2, across: 2 }) },
  { slug: 'manager-jackets-standard', name: 'Manager jackets – standard length', garment: 'managerJacket', kind: 'top', charts: charts('top', ['youth', 'adult', 'ladies'], { longSleeve: true, length: 4, across: 4 }) },
  { slug: 'manager-jackets-three-quarter', name: 'Manager jackets – 3/4 length', garment: 'managerLong', kind: 'top', charts: charts('top', ['adult', 'ladies'], { longSleeve: true, length: 22, across: 4 }) },
  { slug: 'athletics-vests', name: 'Athletics vests', garment: 'vest', kind: 'vest', charts: charts('vest', ALL) },
  { slug: 'tight-fit-undershirts', name: 'Tight fit undershirts', garment: 'baseLayer', kind: 'top', charts: charts('top', ['youth', 'adult', 'ladies'], { longSleeve: true, across: -4 }) },
  { slug: 'bowls-shorts', name: 'Bowls shorts', garment: 'bowlsShorts', kind: 'shorts', charts: charts('shorts', ['adult', 'ladies'], { length: 4 }) },
  { slug: 'bowls-trousers', name: 'Bowls trousers', garment: 'bowlsTrousers', kind: 'trousers', charts: charts('trousers', ['adult', 'ladies']) },
]

/** True once at least one size in the range has a measurement filled in. */
const CM_PER_INCH = 2.54

/** A chart value for display, in cm or converted to inches ('86-91' stays a range). */
export function formatValue(value, column, useInches) {
  if (value == null || value === '') return '–'
  if (COLUMNS[column].unit || !useInches) return String(value)
  return String(value)
    .split(/\s*[-–]\s*/)
    .map((part) => (Number.isNaN(Number(part)) ? part : (Number(part) / CM_PER_INCH).toFixed(1)))
    .join('–')
}

export const hasMeasurements = (chart) => chart.rows.some((row) => chart.columns.some((c) => row[c] != null && row[c] !== ''))
