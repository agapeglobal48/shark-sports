import { useId } from 'react'
import { LOGO } from '../config.js'
import { GARMENTS, isLight } from './garments.js'

function PatternShapes({ pattern, color, mirrored, uid }) {
  const shapes = {
    solid: null,
    stripes: Array.from({ length: 5 }, (_, i) => <rect key={i} x={20 + i * 80} y="0" width="40" height="440" />),
    pinstripe: Array.from({ length: 12 }, (_, i) => <rect key={i} x={14 + i * 34} y="0" width="5" height="440" />),
    hoops: Array.from({ length: 6 }, (_, i) => <rect key={i} x="0" y={40 + i * 76} width="400" height="38" />),
    halves: <rect x="200" y="0" width="200" height="440" />,
    sash: <polygon points="280,0 360,0 120,440 40,440" />,
    chevron: <polygon points="0,110 200,270 400,110 400,180 200,340 0,180" />,
    panels: (
      <>
        <rect x="0" y="0" width="132" height="440" />
        <rect x="268" y="0" width="132" height="440" />
      </>
    ),
    shoulders: <path d="M0 0 H400 V150 Q200 118 0 150 Z" />,
    fade: (
      <>
        <defs>
          <linearGradient id={`fade-${uid}`} x1="0" x2="0" y1="1" y2="0.2">
            <stop offset="0" stopColor={color} />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="400" height="440" fill={`url(#fade-${uid})`} />
      </>
    ),
    // Cricket designs
    // Raglan: sleeves and shoulders in the second colour, cut diagonally from the collar to the underarm.
    raglan: (
      <>
        <path d="M0 0 H152 L88 176 L84 440 H0 Z" />
        <path d="M400 0 H248 L312 176 L316 440 H400 Z" />
      </>
    ),
    // Sweep: a curved band from the left shoulder down to the right hip, with a thin line beside it.
    sweep: (
      <>
        <path d="M96 52 C150 170 250 236 400 258 V318 C236 296 130 214 52 86 Z" />
        <path d="M40 112 C118 236 226 316 400 336 V350 C222 332 110 252 30 126 Z" />
      </>
    ),
    // Pace: two bands rising across the chest.
    pace: (
      <>
        <polygon points="0,300 400,124 400,160 0,336" />
        <polygon points="0,352 400,176 400,190 0,366" />
      </>
    ),
    // Side panels: narrow panels from the underarm to the hem, and the sleeves' undersides.
    sidePanels: (
      <>
        <path d="M80 168 L126 178 L122 440 H78 Z M36 112 L6 204 L30 214 L62 120 Z" />
        <path d="M320 168 L274 178 L278 440 H322 Z M364 112 L394 204 L370 214 L338 120 Z" />
      </>
    ),
    // Shoulder fade: solid colour across the shoulders, fading out by mid-chest.
    topFade: (
      <>
        <defs>
          <linearGradient id={`topfade-${uid}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0.12" stopColor={color} />
            <stop offset="0.6" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="400" height="440" fill={`url(#topfade-${uid})`} />
      </>
    ),
  }
  return (
    <g fill={color} transform={mirrored ? 'translate(400 0) scale(-1 1)' : undefined}>
      {shapes[pattern]}
    </g>
  )
}

/**
 * One side of a kit. `kit` holds the garment, pattern and colours plus any
 * customisation (logos, sponsors, names and numbers).
 */
export function KitFace({ kit, side = 'front', svgRef, className = 'h-full w-full', label, variant }) {
  // 'texture': flat artwork for the 3D viewer, which adds its own light and shadow.
  const flat = variant === 'texture'
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const garment = GARMENTS[kit.garment] ?? GARMENTS.shirt
  const body = garment[side]
  const trims = side === 'front' ? garment.trimFront : garment.trimBack
  const layout = garment.layout
  const clipId = `kit-clip-${uid}`
  const shadeId = `kit-shade-${uid}`
  const clubLogo = kit.logos?.[kit.placedLogo] ?? null
  // White logo on dark kit, dark logo on pale kit; the shadow keeps it visible on stripes.
  const makoFilter = isLight(kit.primary) ? 'invert(1) drop-shadow(0 0 1px rgba(255,255,255,0.7))' : 'drop-shadow(0 0 1px rgba(0,0,0,0.75))'
  const text = {
    fill: kit.textColor ?? '#ffffff',
    fontFamily: kit.font ?? 'Manrope, Arial, sans-serif',
    fontWeight: kit.bold === false ? 500 : 800,
    fontStyle: kit.italic ? 'italic' : 'normal',
    textAnchor: 'middle',
    ...(kit.outlineColor && kit.outlineColor !== 'none' && { stroke: kit.outlineColor, strokeWidth: 3, paintOrder: 'stroke', strokeLinejoin: 'round' }),
  }
  const sleeveImage = (choice) => (choice === 'mako' ? LOGO : choice === 'club' ? clubLogo : null)
  const logoX = (layout?.logoX ?? { left: 262, center: 200, right: 138 })[kit.logoPlace ?? 'left']
  const logoSize = kit.logoSize ?? 56
  const makoX = kit.logoPlace === 'right' ? 262 : 138

  const fillRule = garment.evenOdd ? 'evenodd' : undefined
  const id = (name) => `kit-${name}-${uid}`

  // Print (logos, sponsor, names, numbers) is drawn on the fabric, so it picks up the folds and shading.
  const print =
    layout &&
    (side === 'front' ? (
      <>
        {/* Mako mark on the chest, opposite the club badge */}
        {!layout.small && <image href={LOGO} x={makoX - 26} y={layout.logoY - 8} width="52" height="16" preserveAspectRatio="xMidYMid meet" style={{ filter: makoFilter }} />}
        {clubLogo && <image href={clubLogo} x={logoX - logoSize / 2} y={layout.logoY - logoSize / 2} width={logoSize} height={logoSize} preserveAspectRatio="xMidYMid meet" />}
        {layout.sleeves &&
          [kit.sleeveRight, kit.sleeveLeft].map((choice, i) => {
            const href = sleeveImage(choice)
            if (!href) return null
            const [x, y] = layout.sleeves[i]
            return <image key={i} href={href} x={x - 18} y={y - 18} width="36" height="36" preserveAspectRatio="xMidYMid meet" style={{ filter: choice === 'mako' ? makoFilter : undefined }} />
          })}
        {kit.sponsorFront && layout.sponsorY && (
          <text x="200" y={layout.sponsorY} fontSize={kit.sponsorFront.length > 10 ? 24 : 32} {...text}>
            {kit.sponsorFront}
          </text>
        )}
        {kit.number && kit.centralNumber && (
          <text x={layout.numberX ?? 200} y={layout.numberY} fontSize={layout.small ? 54 : 62} {...text}>
            {kit.number}
          </text>
        )}
        {kit.number && layout.small && !kit.centralNumber && (
          <text x={layout.numberX} y={layout.numberY} fontSize="54" {...text}>
            {kit.number}
          </text>
        )}
        {kit.initials && (
          <text x={layout.initials[0]} y={layout.initials[1]} fontSize="20" {...text}>
            {kit.initials}
          </text>
        )}
      </>
    ) : (
      <>
        {kit.backUpper && layout.backUpperY && (
          <text x="200" y={layout.backUpperY} fontSize="18" {...text}>
            {kit.backUpper}
          </text>
        )}
        {kit.name && layout.nameY && (
          <text x="200" y={layout.nameY} fontSize="30" letterSpacing="2" {...text}>
            {kit.name}
          </text>
        )}
        {kit.number && (
          <text x="200" y={layout.backNumberY} fontSize={layout.small ? 70 : 120} {...text}>
            {kit.number}
          </text>
        )}
        {kit.backLower && layout.backLowerY && (
          <text x="200" y={layout.backLowerY} fontSize="20" {...text}>
            {kit.backLower}
          </text>
        )}
      </>
    ))
  // Back view: folds mirror so the light still comes from the same side.
  const folds = garment.folds
  const foldFlip = side === 'back' ? 'translate(400 0) scale(-1 1)' : undefined

  return (
    <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 440" className={className} role="img" aria-label={label ?? `Kit, ${side}`}>
      <defs>
        <clipPath id={clipId}>
          <path d={body} clipRule={fillRule} />
        </clipPath>
        {/* Rounded body: shadow at the sides, light across the chest */}
        <linearGradient id={shadeId} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.38" />
          <stop offset="0.14" stopColor="#000" stopOpacity="0.1" />
          <stop offset="0.36" stopColor="#fff" stopOpacity="0.06" />
          <stop offset="0.6" stopColor="#000" stopOpacity="0" />
          <stop offset="0.86" stopColor="#000" stopOpacity="0.12" />
          <stop offset="1" stopColor="#000" stopOpacity="0.4" />
        </linearGradient>
        <linearGradient id={id('drop')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.06" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.2" />
        </linearGradient>
        {/* Soft studio light from the upper left */}
        <radialGradient id={id('key')} cx="0.36" cy="0.26" r="0.6">
          <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.04" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('collar')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.25" />
          <stop offset="1" stopColor="#000" stopOpacity="0.2" />
        </linearGradient>
        <filter id={id('rim')} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        <filter id={id('fold')} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <filter id={id('ridge')} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <filter id={id('shadow')} x="-15%" y="-15%" width="130%" height="130%">
          <feDropShadow dx="0" dy="8" stdDeviation="8" floodColor="#000" floodOpacity="0.32" />
        </filter>
        {/* Cloth drape: gently bends the colours and print, as fabric does */}
        <filter id={id('drape')} x="0" y="0" width="400" height="440" filterUnits="userSpaceOnUse">
          <feTurbulence type="fractalNoise" baseFrequency="0.0045 0.011" numOctaves="1" seed="7" result="wave" />
          <feDisplacementMap in="SourceGraphic" in2="wave" scale="12" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        {/* Woven grain of the fabric */}
        <filter id={id('grain')} x="0" y="0" width="400" height="440" filterUnits="userSpaceOnUse">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        {/* Breathable sports mesh: tiny holes in a grid */}
        <pattern id={id('mesh')} width="3.4" height="3.4" patternUnits="userSpaceOnUse">
          <circle cx="1.7" cy="1.7" r="0.5" fill="#000" fillOpacity="0.1" />
        </pattern>
        {/* Ribbed cuff (socks) */}
        <pattern id={id('rib')} width="7" height="10" patternUnits="userSpaceOnUse">
          <rect width="2.6" height="10" fill="#000" fillOpacity="0.16" />
          <rect x="3.4" width="1.4" height="10" fill="#fff" fillOpacity="0.1" />
        </pattern>
        {/* Ribbed knit for sweaters */}
        <pattern id={id('knit')} width="12" height="18" patternUnits="userSpaceOnUse">
          <rect width="12" height="18" fill="#fff" fillOpacity="0.05" />
          <rect x="0" width="2.5" height="18" fill="#000" fillOpacity="0.12" />
          <path d="M6 0 Q9.5 4.5 6 9 Q2.5 13.5 6 18" fill="none" stroke="#000" strokeOpacity="0.1" strokeWidth="1.4" />
        </pattern>
      </defs>

      <g filter={flat ? undefined : `url(#${id('shadow')})`}>
        {/* Inside of the shirt and the collar behind it, seen through the neck */}
        {side === 'front' && garment.neck && (
          <>
            <path d={garment.neck} fill={kit.primary} />
            <path d={garment.neck} fill="#000" fillOpacity="0.5" />
          </>
        )}
        {side === 'front' && garment.neckBand && (
          <>
            <path d={garment.neckBand} fill={kit.trim} />
            <path d={garment.neckBand} fill="#000" fillOpacity="0.25" />
          </>
        )}
        <g clipPath={`url(#${clipId})`}>
          <g filter={`url(#${id('drape')})`}>
            <rect width="400" height="440" fill={kit.primary} />
            <PatternShapes pattern={kit.pattern} color={kit.secondary} mirrored={side === 'back'} uid={uid} />
            {trims.map((d) => (
              <path key={d} d={d} fill={kit.trim} />
            ))}
            {garment.stripes?.map((d) => (
              <path key={`stripe-${d}`} d={d} fill={kit.primary} />
            ))}
            {print}
          </g>
          {/* Fabric surface */}
          <rect width="400" height="440" filter={`url(#${id('grain')})`} opacity="0.22" style={{ mixBlendMode: 'overlay' }} />
          {garment.mesh && <rect width="400" height="440" fill={`url(#${id('mesh')})`} />}
          {garment.knit && <rect width="400" height="440" fill={`url(#${id('knit')})`} />}
          {garment.ribs && <rect x={garment.ribs[0]} y={garment.ribs[1]} width={garment.ribs[2]} height={garment.ribs[3]} fill={`url(#${id('rib')})`} />}
          {/* Sleeves sit slightly in shadow */}
          {garment.sleeveShade?.map((d, i) => (
            <path key={`sleeve-${i}`} d={d} fill="#000" fillOpacity="0.09" />
          ))}
          {/* Folds in the cloth */}
          {folds && (
            <g fill="none" strokeLinecap="round" transform={foldFlip}>
              <g stroke="#000" strokeOpacity={(isLight(kit.primary) ? 0.14 : 0.3) * (flat ? 0.5 : 1)} strokeWidth="16" filter={`url(#${id('fold')})`}>
                {folds.shadow.map((d) => (
                  <path key={d} d={d} />
                ))}
              </g>
              <g stroke="#fff" strokeOpacity="0.13" strokeWidth="10" filter={`url(#${id('ridge')})`}>
                {folds.light.map((d) => (
                  <path key={d} d={d} />
                ))}
              </g>
            </g>
          )}
          {!flat && (
            <>
              <rect width="400" height="440" fill={`url(#${shadeId})`} />
              <rect width="400" height="440" fill={`url(#${id('drop')})`} />
              <rect width="400" height="440" fill={`url(#${id('key')})`} />
            </>
          )}
          {/* Sewn seams: a dark stitch line with a light edge beside it */}
          {garment.seams?.map((d) => (
            <g key={`seam-${d}`} fill="none" strokeLinecap="round">
              <path d={d} stroke="#000" strokeOpacity="0.16" strokeWidth="5" />
              <path d={d} stroke="#000" strokeOpacity="0.35" strokeWidth="1.3" />
              <path d={d} stroke="#fff" strokeOpacity="0.22" strokeWidth="1" transform="translate(2 0)" />
            </g>
          ))}
          {/* Top-stitching on hems and cuffs */}
          {garment.stitches?.map((d) => (
            <g key={`stitch-${d}`} fill="none" strokeDasharray="3.2 2.4" strokeLinecap="round">
              <path d={d} stroke="#fff" strokeOpacity="0.2" strokeWidth="1" transform="translate(0 1)" />
              <path d={d} stroke="#000" strokeOpacity="0.45" strokeWidth="1" />
            </g>
          ))}
          {/* A little darker right at the edges */}
          {!flat && <path d={body} fillRule={fillRule} fill="none" stroke="#000" strokeOpacity="0.3" strokeWidth="12" filter={`url(#${id('rim')})`} />}
        </g>
        {side === 'front' &&
          garment.collar.map((d) => (
            <g key={`collar-${d}`}>
              <path d={d} fill={kit.trim} />
              <path d={d} fill={`url(#${id('collar')})`} />
              <path d={d} fill="none" stroke="#000" strokeOpacity="0.25" strokeWidth="1" />
            </g>
          ))}
        <path d={body} fillRule={fillRule} fill="none" stroke="#000" strokeOpacity="0.25" strokeWidth="1.2" />
        {/* Steel face guard on helmets */}
        {side === 'front' && garment.grille && (
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            {garment.grille.map((d) => (
              <path key={`g-${d}`} d={d} stroke="#5f6770" strokeWidth="8" />
            ))}
            {garment.grille.map((d) => (
              <path key={`gh-${d}`} d={d} stroke="#d9dee3" strokeWidth="2.5" transform="translate(-1 -1.5)" />
            ))}
          </g>
        )}
        {garment.button && <circle cx={garment.button[0]} cy={garment.button[1]} r="7" fill={kit.trim} stroke="#000" strokeOpacity="0.3" />}
      </g>
    </svg>
  )
}
