// Garment drawings and helpers for the Kit Builder.

// Garment drawings on a 400 × 440 canvas.
const topBody = (neck) =>
  `M140 40 C160 ${neck} 240 ${neck} 260 40 L318 62 L388 150 L338 190 L306 150 L306 410 Q200 422 94 410 L94 150 L62 190 L12 150 L82 62 Z`
const longBody = (neck) =>
  `M140 40 C160 ${neck} 240 ${neck} 260 40 L318 62 Q352 96 368 250 L380 392 L336 398 L318 262 L306 170 L306 410 Q200 422 94 410 L94 170 L82 262 L64 398 L20 392 L32 250 Q48 96 82 62 Z`
const vestBody = (neck) =>
  `M130 40 L160 40 C165 ${neck} 235 ${neck} 240 40 L270 40 C272 90 290 130 318 150 L312 410 Q200 422 88 410 L82 150 C110 130 128 90 130 40 Z`
const SHORTS_BODY = 'M80 60 H320 L362 340 H228 L200 190 L172 340 H38 Z'
const SOCK_BODY = 'M150 20 H250 V290 C250 318 262 330 300 344 C336 357 348 384 336 410 C328 426 306 428 290 428 L190 428 C162 428 150 404 150 380 Z'
const CUFFS = ['M12 150 L62 190 L70 180 L21 139 Z', 'M388 150 L338 190 L330 180 L379 139 Z']
const LONG_CUFFS = ['M20 392 L64 398 L62 416 L18 410 Z', 'M380 392 L336 398 L338 416 L382 410 Z']
const CREW_FRONT = 'M140 40 C160 72 240 72 260 40 L270 44 C245 88 155 88 130 44 Z'
const CREW_BACK = 'M140 40 C160 52 240 52 260 40 L270 44 C245 66 155 66 130 44 Z'
const SHORTS_TRIM = ['M80 60 H320 L323 84 H77 Z', 'M41 318 H174 L172 340 H38 Z', 'M226 318 H359 L362 340 H228 Z']
const VEST_ARMS = ['M130 40 C128 90 110 130 82 150 L92 158 C120 136 140 96 142 40 Z', 'M270 40 C272 90 290 130 318 150 L308 158 C280 136 260 96 258 40 Z']

const TOP_LAYOUT = {
  logoY: 140,
  sponsorY: 215,
  numberY: 300,
  initials: [262, 385],
  nameY: 125,
  backNumberY: 265,
  backUpperY: 82,
  backLowerY: 372,
  sleeves: [
    [50, 128],
    [350, 128],
  ],
}

export const GARMENTS = {
  shirt: {
    front: topBody(72),
    back: topBody(52),
    trimFront: [CREW_FRONT, ...CUFFS],
    trimBack: [CREW_BACK, ...CUFFS],
    collar: [CREW_FRONT],
    layout: TOP_LAYOUT,
  },
  longSleeve: {
    front: longBody(72),
    back: longBody(52),
    trimFront: [CREW_FRONT, ...LONG_CUFFS],
    trimBack: [CREW_BACK, ...LONG_CUFFS],
    collar: [CREW_FRONT],
    layout: {
      ...TOP_LAYOUT,
      sleeves: [
        [52, 200],
        [348, 200],
      ],
    },
  },
  rugby: {
    front: topBody(88),
    back: topBody(52),
    trimFront: ['M132 42 L196 116 L150 130 L112 54 Z', 'M268 42 L204 116 L250 130 L288 54 Z', 'M192 104 H208 V182 H192 Z', ...CUFFS],
    trimBack: [CREW_BACK, ...CUFFS],
    collar: ['M132 42 L196 116 L150 130 L112 54 Z', 'M268 42 L204 116 L250 130 L288 54 Z', 'M192 104 H208 V182 H192 Z'],
    layout: { ...TOP_LAYOUT, logoY: 165, sponsorY: 230 },
  },
  polo: {
    front: topBody(88),
    back: topBody(52),
    trimFront: ['M140 40 L196 104 L160 116 L122 50 Z', 'M260 40 L204 104 L240 116 L278 50 Z', 'M193 96 H207 V170 H193 Z', ...CUFFS],
    trimBack: [CREW_BACK, ...CUFFS],
    collar: ['M140 40 L196 104 L160 116 L122 50 Z', 'M260 40 L204 104 L240 116 L278 50 Z', 'M193 96 H207 V170 H193 Z'],
    layout: { ...TOP_LAYOUT, logoY: 160, sponsorY: 230 },
  },
  vest: {
    front: vestBody(95),
    back: vestBody(72),
    trimFront: ['M160 40 C165 95 235 95 240 40 L250 40 C246 112 154 112 150 40 Z', ...VEST_ARMS],
    trimBack: ['M160 40 C165 72 235 72 240 40 L250 40 C246 90 154 90 150 40 Z', ...VEST_ARMS],
    collar: [],
    layout: { ...TOP_LAYOUT, logoY: 165, sponsorY: 232, numberY: 310, nameY: 145, backNumberY: 280, backUpperY: 112, sleeves: null },
  },
  shorts: {
    front: SHORTS_BODY,
    back: SHORTS_BODY,
    trimFront: SHORTS_TRIM,
    trimBack: SHORTS_TRIM,
    collar: [],
    layout: { logoY: 125, logoX: { left: 262, center: 262, right: 138 }, numberY: 290, numberX: 112, initials: [288, 295], backNumberY: 215, sleeves: null, small: true },
  },
  socks: {
    front: SOCK_BODY,
    back: SOCK_BODY,
    trimFront: ['M150 20 H250 V66 H150 Z', 'M150 78 H250 V92 H150 Z'],
    trimBack: ['M150 20 H250 V66 H150 Z', 'M150 78 H250 V92 H150 Z'],
    collar: [],
    layout: null,
  },
  // Accessories and extra items. They take colours and designs but no print.
  quarterZip: {
    front: longBody(60),
    back: longBody(52),
    trimFront: ['M138 22 C160 34 240 34 262 22 L262 42 C240 64 160 64 138 42 Z', 'M197 50 H203 V200 H197 Z', ...LONG_CUFFS],
    trimBack: ['M138 22 C160 34 240 34 262 22 L262 42 C240 60 160 60 138 42 Z', ...LONG_CUFFS],
    collar: ['M138 22 C160 34 240 34 262 22 L262 42 C240 64 160 64 138 42 Z', 'M197 50 H203 V200 H197 Z'],
    layout: { ...TOP_LAYOUT, sponsorY: 240, sleeves: [[52, 200], [348, 200]] },
  },
  leggings: {
    front: 'M120 30 H280 L292 120 L300 420 H226 L208 170 L200 150 L192 170 L174 420 H100 L108 120 Z',
    back: 'M120 30 H280 L292 120 L300 420 H226 L208 170 L200 150 L192 170 L174 420 H100 L108 120 Z',
    trimFront: ['M120 30 H280 L283 60 H117 Z', 'M100 398 H174 V420 H100 Z', 'M226 398 H300 V420 H226 Z'],
    trimBack: ['M120 30 H280 L283 60 H117 Z', 'M100 398 H174 V420 H100 Z', 'M226 398 H300 V420 H226 Z'],
    collar: [],
    layout: null,
  },
  bobbleHat: {
    front: 'M115 320 C115 200 150 140 200 140 C250 140 285 200 285 320 Z M100 290 H300 V390 Q200 404 100 390 Z M200 50 C228 50 250 72 250 100 C250 128 228 150 200 150 C172 150 150 128 150 100 C150 72 172 50 200 50 Z',
    back: 'M115 320 C115 200 150 140 200 140 C250 140 285 200 285 320 Z M100 290 H300 V390 Q200 404 100 390 Z M200 50 C228 50 250 72 250 100 C250 128 228 150 200 150 C172 150 150 128 150 100 C150 72 172 50 200 50 Z',
    trimFront: ['M90 290 H310 V400 H90 Z', 'M200 50 C228 50 250 72 250 100 C250 128 228 150 200 150 C172 150 150 128 150 100 C150 72 172 50 200 50 Z'],
    trimBack: ['M90 290 H310 V400 H90 Z', 'M200 50 C228 50 250 72 250 100 C250 128 228 150 200 150 C172 150 150 128 150 100 C150 72 172 50 200 50 Z'],
    collar: [],
    layout: null,
  },
  bucketHat: {
    front: 'M135 275 C135 185 160 140 200 140 C240 140 265 185 265 275 Z M50 300 C80 245 320 245 350 300 C352 326 48 326 50 300 Z',
    back: 'M135 275 C135 185 160 140 200 140 C240 140 265 185 265 275 Z M50 300 C80 245 320 245 350 300 C352 326 48 326 50 300 Z',
    trimFront: ['M130 236 H270 V266 H130 Z'],
    trimBack: ['M130 236 H270 V266 H130 Z'],
    collar: [],
    layout: null,
  },
  tie: {
    front: 'M178 30 H222 L234 72 L213 92 L262 380 L200 430 L138 380 L187 92 L166 72 Z',
    back: 'M178 30 H222 L234 72 L213 92 L262 380 L200 430 L138 380 L187 92 L166 72 Z',
    trimFront: ['M178 30 H222 L234 72 L213 92 H187 L166 72 Z'],
    trimBack: ['M178 30 H222 L234 72 L213 92 H187 L166 72 Z'],
    collar: [],
    layout: null,
  },
  scrunchie: {
    front: 'M200 60 C290 60 350 130 350 220 C350 310 290 380 200 380 C110 380 50 310 50 220 C50 130 110 60 200 60 Z M200 150 C160 150 130 180 130 220 C130 260 160 290 200 290 C240 290 270 260 270 220 C270 180 240 150 200 150 Z',
    back: 'M200 60 C290 60 350 130 350 220 C350 310 290 380 200 380 C110 380 50 310 50 220 C50 130 110 60 200 60 Z M200 150 C160 150 130 180 130 220 C130 260 160 290 200 290 C240 290 270 260 270 220 C270 180 240 150 200 150 Z',
    trimFront: [],
    trimBack: [],
    collar: [],
    evenOdd: true,
    layout: null,
  },
  sliders: {
    front: 'M200 30 C250 30 272 70 272 130 L270 340 C268 400 240 428 200 428 C160 428 132 400 130 340 L128 130 C128 70 150 30 200 30 Z M112 110 H288 V230 H112 Z',
    back: 'M200 30 C250 30 272 70 272 130 L270 340 C268 400 240 428 200 428 C160 428 132 400 130 340 L128 130 C128 70 150 30 200 30 Z',
    trimFront: ['M112 110 H288 V230 H112 Z'],
    trimBack: [],
    collar: [],
    layout: null,
  },
}

export const garmentHasSleeves = (garment) => Boolean(GARMENTS[garment]?.layout?.sleeves)
export const garmentTakesPrint = (garment) => Boolean(GARMENTS[garment]?.layout)

// True for pale colours, where a white logo would disappear.
export function isLight(hex) {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  return 0.299 * r + 0.587 * g + 0.114 * b > 170
}
