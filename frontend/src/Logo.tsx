import icon from '../../brand/staywords-icon.svg'
import dark from '../../brand/staywords-logo-dark.svg'
import light from '../../brand/staywords-logo.svg'

export function Logo() {
  return (
    <span className="logo">
      <img src={icon} alt="" width={64} height={64} />
      <picture>
        <source srcSet={dark} media="(prefers-color-scheme: dark)" />
        <img src={light} alt="Staywords" width={2223} height={674} />
      </picture>
    </span>
  )
}
