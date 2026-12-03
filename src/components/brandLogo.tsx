import logoMark from '../assets/erplogo-mark.png'

// the system logo: the "F" mark (src/assets/erplogo-mark.png, a cropped copy of erplogo.png) and the name.
// Used by the header, sign-in card, error pages, landing page and registration panel.

const SYSTEM_NAME = 'Finance ERP'

type BrandLogoProps = {
  /** height of the mark in px; the name scales with it */
  size?: number
  /** hide the name and show the mark alone */
  markOnly?: boolean
  className?: string
}

export function BrandLogo({ size = 32, markOnly = false, className = '' }: BrandLogoProps) {
  return (
    <span className={`inline-flex items-center ${className}`} style={{ gap: Math.round(size * 0.3) }}>
      <img src={logoMark} alt={markOnly ? SYSTEM_NAME : ''} style={{ height: size, width: size }} className="shrink-0 object-contain" />
      {!markOnly && (
        <span className="whitespace-nowrap font-bold leading-none text-gray-900" style={{ fontSize: Math.round(size * 0.55) }}>
          Finance <span className="text-brand-dark">ERP</span>
        </span>
      )}
    </span>
  )
}
