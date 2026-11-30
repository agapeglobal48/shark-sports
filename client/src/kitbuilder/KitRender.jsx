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
export function KitFace({ kit, side = 'front', svgRef, className = 'h-full w-full', label }) {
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

  return (
    <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 440" className={className} role="img" aria-label={label ?? `Kit, ${side}`}>
      <defs>
        <clipPath id={clipId}>
          <path d={body} clipRule={garment.evenOdd ? 'evenodd' : undefined} />
        </clipPath>
        <linearGradient id={shadeId} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.26" />
          <stop offset="0.28" stopColor="#fff" stopOpacity="0.08" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0.02" />
          <stop offset="1" stopColor="#000" stopOpacity="0.28" />
        </linearGradient>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <rect width="400" height="440" fill={kit.primary} />
        <PatternShapes pattern={kit.pattern} color={kit.secondary} mirrored={side === 'back'} uid={uid} />
        {trims.map((d) => (
          <path key={d} d={d} fill={kit.trim} />
        ))}
        <rect width="400" height="440" fill={`url(#${shadeId})`} />
      </g>
      {side === 'front' && garment.collar.map((d) => <path key={`collar-${d}`} d={d} fill={kit.trim} />)}
      <path d={body} fillRule={garment.evenOdd ? 'evenodd' : undefined} fill="none" stroke="#000" strokeOpacity="0.18" strokeWidth="1.5" />

      {layout &&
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
        ))}
    </svg>
  )
}
