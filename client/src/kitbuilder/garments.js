// Garment drawings and helpers for the Kit Builder.

// Garment drawings on a 400 × 440 canvas.
const topBody = (neck) =>
  `M150 38 C166 ${neck} 234 ${neck} 250 38 L300 50 C334 60 352 82 364 112 L394 204 L332 230 L312 172 C314 250 316 330 312 412 Q200 428 88 412 C84 330 86 250 88 172 L68 230 L6 204 L36 112 C48 82 66 60 100 50 Z`
const longBody = (neck) =>
  `M150 38 C166 ${neck} 234 ${neck} 250 38 L300 50 C334 60 352 84 362 130 L386 388 L340 398 L318 250 L312 176 C314 250 316 330 312 412 Q200 428 88 412 C84 330 86 250 88 176 L82 250 L60 398 L14 388 L38 130 C48 84 66 60 100 50 Z`
const vestBody = (neck) =>
  `M130 40 L160 40 C165 ${neck} 235 ${neck} 240 40 L270 40 C272 90 290 130 318 150 L312 410 Q200 422 88 410 L82 150 C110 130 128 90 130 40 Z`
const SHORTS_BODY = 'M80 60 H320 L362 340 H228 L200 190 L172 340 H38 Z'
const SOCK_BODY = 'M150 20 H250 V290 C250 318 262 330 300 344 C336 357 348 384 336 410 C328 426 306 428 290 428 L190 428 C162 428 150 404 150 380 Z'
const CUFFS = ['M6 204 L68 230 L72 218 L10 192 Z', 'M394 204 L332 230 L328 218 L390 192 Z']
const LONG_CUFFS = ['M14 388 L60 398 L62 380 L16 370 Z', 'M386 388 L340 398 L338 380 L384 370 Z']
const CREW_FRONT = 'M150 38 C166 72 234 72 250 38 L262 42 C244 88 156 88 138 42 Z'
const CREW_BACK = 'M150 38 C166 50 234 50 250 38 L262 42 C244 66 156 66 138 42 Z'
const SHORTS_TRIM = ['M80 60 H320 L323 84 H77 Z', 'M41 318 H174 L172 340 H38 Z', 'M226 318 H359 L362 340 H228 Z']
const VEST_ARMS = ['M130 40 C128 90 110 130 82 150 L92 158 C120 136 140 96 142 40 Z', 'M270 40 C272 90 290 130 318 150 L308 158 C280 136 260 96 258 40 Z']

// Inside of the shirt seen through the neck opening (front view only), and the collar behind it.
const neckInside = (neck) => `M150 38 C166 ${neck} 234 ${neck} 250 38 C232 26 168 26 150 38 Z`
const BACK_COLLAR = 'M150 38 C168 26 232 26 250 38 L243 42 C226 33 174 33 157 42 Z'
// Sleeve seams and the sleeves themselves, shaded a little darker than the body.
const SHORT_SLEEVE_SEAMS = ['M100 50 Q106 118 88 172', 'M300 50 Q294 118 312 172']
const LONG_SLEEVE_SEAMS = ['M100 50 Q106 120 88 176', 'M300 50 Q294 120 312 176']
const SHORT_SLEEVES = [
  'M100 50 C66 60 48 82 36 112 L6 204 L68 230 L88 172 Q106 118 100 50 Z',
  'M300 50 C334 60 352 82 364 112 L394 204 L332 230 L312 172 Q294 118 300 50 Z',
]
const LONG_SLEEVES = [
  'M100 50 C66 60 48 84 38 130 L14 388 L60 398 L82 250 L88 176 Q106 120 100 50 Z',
  'M300 50 C334 60 352 84 362 130 L386 388 L340 398 L318 250 L312 176 Q294 120 300 50 Z',
]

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
    [56, 158],
    [344, 158],
  ],
}

export const GARMENTS = {
  shirt: {
    sleeveShade: SHORT_SLEEVES,
    neckBand: BACK_COLLAR,
    neck: neckInside(72),
    seams: SHORT_SLEEVE_SEAMS,
    front: topBody(72),
    back: topBody(52),
    trimFront: [CREW_FRONT, ...CUFFS],
    trimBack: [CREW_BACK, ...CUFFS],
    collar: [CREW_FRONT],
    layout: TOP_LAYOUT,
  },
  longSleeve: {
    sleeveShade: LONG_SLEEVES,
    neckBand: BACK_COLLAR,
    neck: neckInside(72),
    seams: LONG_SLEEVE_SEAMS,
    front: longBody(72),
    back: longBody(52),
    trimFront: [CREW_FRONT, ...LONG_CUFFS],
    trimBack: [CREW_BACK, ...LONG_CUFFS],
    collar: [CREW_FRONT],
    layout: {
      ...TOP_LAYOUT,
      sleeves: [
        [58, 200],
        [342, 200],
      ],
    },
  },
  rugby: {
    sleeveShade: SHORT_SLEEVES,
    neck: neckInside(88),
    seams: SHORT_SLEEVE_SEAMS,
    front: topBody(88),
    back: topBody(52),
    trimFront: ['M132 42 L196 116 L150 130 L112 54 Z', 'M268 42 L204 116 L250 130 L288 54 Z', 'M192 104 H208 V182 H192 Z', ...CUFFS],
    trimBack: [CREW_BACK, ...CUFFS],
    collar: ['M132 42 L196 116 L150 130 L112 54 Z', 'M268 42 L204 116 L250 130 L288 54 Z', 'M192 104 H208 V182 H192 Z'],
    layout: { ...TOP_LAYOUT, logoY: 165, sponsorY: 230 },
  },
  polo: {
    sleeveShade: SHORT_SLEEVES,
    neck: neckInside(88),
    seams: SHORT_SLEEVE_SEAMS,
    front: topBody(88),
    back: topBody(52),
    trimFront: ['M140 40 L196 104 L160 116 L122 50 Z', 'M260 40 L204 104 L240 116 L278 50 Z', 'M193 96 H207 V170 H193 Z', ...CUFFS],
    trimBack: [CREW_BACK, ...CUFFS],
    collar: ['M140 40 L196 104 L160 116 L122 50 Z', 'M260 40 L204 104 L240 116 L278 50 Z', 'M193 96 H207 V170 H193 Z'],
    layout: { ...TOP_LAYOUT, logoY: 160, sponsorY: 230 },
  },
  vest: {
    neck: 'M160 40 C165 95 235 95 240 40 C225 33 175 33 160 40 Z',
    front: vestBody(95),
    back: vestBody(72),
    trimFront: ['M160 40 C165 95 235 95 240 40 L250 40 C246 112 154 112 150 40 Z', ...VEST_ARMS],
    trimBack: ['M160 40 C165 72 235 72 240 40 L250 40 C246 90 154 90 150 40 Z', ...VEST_ARMS],
    collar: [],
    layout: { ...TOP_LAYOUT, logoY: 165, sponsorY: 232, numberY: 310, nameY: 145, backNumberY: 280, backUpperY: 112, sleeves: null },
  },
  shorts: {
    seams: ['M200 84 V188', 'M84 84 L72 318', 'M316 84 L328 318'],
    front: SHORTS_BODY,
    back: SHORTS_BODY,
    trimFront: SHORTS_TRIM,
    trimBack: SHORTS_TRIM,
    collar: [],
    layout: { logoY: 125, logoX: { left: 262, center: 262, right: 138 }, numberY: 290, numberX: 112, initials: [288, 295], backNumberY: 215, sleeves: null, small: true },
  },
  socks: {
    seams: ['M150 300 C190 312 236 320 262 330'],
    front: SOCK_BODY,
    back: SOCK_BODY,
    trimFront: ['M150 20 H250 V66 H150 Z', 'M150 78 H250 V92 H150 Z'],
    trimBack: ['M150 20 H250 V66 H150 Z', 'M150 78 H250 V92 H150 Z'],
    collar: [],
    layout: null,
  },
  // Accessories and extra items. They take colours and designs but no print.
  quarterZip: {
    sleeveShade: LONG_SLEEVES,
    seams: LONG_SLEEVE_SEAMS,
    front: longBody(60),
    back: longBody(52),
    trimFront: ['M138 22 C160 34 240 34 262 22 L262 42 C240 64 160 64 138 42 Z', 'M197 50 H203 V200 H197 Z', ...LONG_CUFFS],
    trimBack: ['M138 22 C160 34 240 34 262 22 L262 42 C240 60 160 60 138 42 Z', ...LONG_CUFFS],
    collar: ['M138 22 C160 34 240 34 262 22 L262 42 C240 64 160 64 138 42 Z', 'M197 50 H203 V200 H197 Z'],
    layout: { ...TOP_LAYOUT, sponsorY: 240, sleeves: [[58, 200], [342, 200]] },
  },
  leggings: {
    seams: ['M200 60 V150', 'M110 120 L104 398', 'M290 120 L296 398'],
    front: 'M120 30 H280 L292 120 L300 420 H226 L208 170 L200 150 L192 170 L174 420 H100 L108 120 Z',
    back: 'M120 30 H280 L292 120 L300 420 H226 L208 170 L200 150 L192 170 L174 420 H100 L108 120 Z',
    trimFront: ['M120 30 H280 L283 60 H117 Z', 'M100 398 H174 V420 H100 Z', 'M226 398 H300 V420 H226 Z'],
    trimBack: ['M120 30 H280 L283 60 H117 Z', 'M100 398 H174 V420 H100 Z', 'M226 398 H300 V420 H226 Z'],
    collar: [],
    layout: null,
  },
  // Cricket: sleeveless V-neck sweater, trousers, helmet and cap.
  sweater: {
    front: 'M128 40 L170 40 L200 150 L230 40 L272 40 C276 92 292 128 320 146 L316 400 Q200 416 84 400 L80 146 C108 128 124 92 128 40 Z',
    back: 'M128 40 L170 40 C180 56 220 56 230 40 L272 40 C276 92 292 128 320 146 L316 400 Q200 416 84 400 L80 146 C108 128 124 92 128 40 Z',
    trimFront: [
      'M156 40 L170 40 L200 150 L230 40 L244 40 L200 174 Z',
      'M128 40 C124 92 108 128 80 146 L90 156 C118 134 136 96 140 40 Z',
      'M272 40 C276 92 292 128 320 146 L310 156 C282 134 264 96 260 40 Z',
      'M80 366 H320 V378 H80 Z',
      'M80 386 H320 V394 H80 Z',
    ],
    trimBack: [
      'M160 40 L170 40 C180 56 220 56 230 40 L240 40 C228 68 172 68 160 40 Z',
      'M128 40 C124 92 108 128 80 146 L90 156 C118 134 136 96 140 40 Z',
      'M272 40 C276 92 292 128 320 146 L310 156 C282 134 264 96 260 40 Z',
      'M80 366 H320 V378 H80 Z',
      'M80 386 H320 V394 H80 Z',
    ],
    // A thin stripe in the main colour runs inside the V band.
    stripes: ['M163 40 L166 40 L200 160 L234 40 L237 40 L200 167 Z'],
    collar: [],
    neck: 'M170 40 L200 150 L230 40 C218 32 182 32 170 40 Z',
    knit: true,
    layout: { ...TOP_LAYOUT, logoY: 200, sponsorY: null, numberY: 300, nameY: 140, backNumberY: 270, backUpperY: 100, backLowerY: 340, sleeves: null },
  },
  trousers: {
    front: 'M112 30 H288 L302 130 L314 420 H222 L206 172 L200 152 L194 172 L178 420 H86 L98 130 Z',
    back: 'M112 30 H288 L302 130 L314 420 H222 L206 172 L200 152 L194 172 L178 420 H86 L98 130 Z',
    trimFront: ['M112 30 H288 L291 58 H109 Z'],
    trimBack: ['M112 30 H288 L291 58 H109 Z'],
    collar: [],
    seams: ['M200 58 V150', 'M200 62 Q216 100 206 142', 'M118 66 Q138 96 154 62', 'M282 66 Q262 96 246 62', 'M150 172 L132 420', 'M250 172 L268 420'],
    layout: null,
  },
  helmet: {
    front: 'M110 232 C100 140 148 78 200 78 C252 78 300 140 290 232 Z M92 222 H308 Q304 256 200 262 Q96 256 92 222 Z M104 236 Q98 286 124 318 L142 308 Q120 278 124 236 Z M296 236 Q302 286 276 318 L258 308 Q280 278 276 236 Z',
    back: 'M110 232 C100 140 148 78 200 78 C252 78 300 140 290 232 Z M100 222 H300 Q302 300 200 312 Q98 300 100 222 Z',
    trimFront: ['M92 222 H308 Q304 256 200 262 Q96 256 92 222 Z'],
    trimBack: ['M100 222 H300 Q302 300 200 312 Q98 300 100 222 Z'],
    collar: [],
    seams: ['M200 80 V222', 'M140 104 Q160 160 152 222', 'M260 104 Q240 160 248 222'],
    // Metal face guard, drawn in steel whatever the kit colours.
    grille: ['M116 262 Q200 300 284 262', 'M124 298 Q200 334 276 298', 'M138 334 Q200 362 262 334', 'M158 264 L170 348', 'M242 264 L230 348', 'M200 282 V362', 'M116 262 L138 334', 'M284 262 L262 334'],
    layout: null,
  },
  cap: {
    front: 'M110 250 C108 156 150 108 200 108 C250 108 292 156 290 250 Z M84 244 Q200 218 316 244 Q306 286 200 290 Q94 286 84 244 Z',
    back: 'M110 262 C108 156 150 108 200 108 C250 108 292 156 290 262 Q200 276 110 262 Z',
    trimFront: ['M84 244 Q200 218 316 244 Q306 286 200 290 Q94 286 84 244 Z'],
    trimBack: ['M110 244 Q200 258 290 244 L290 262 Q200 276 110 262 Z'],
    collar: [],
    seams: ['M200 110 V236', 'M150 124 Q140 180 146 238', 'M250 124 Q260 180 254 238'],
    button: [200, 112],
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
